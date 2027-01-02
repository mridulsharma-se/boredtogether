import { test, expect } from "@playwright/test";
test("desktop and mobile guests share chat and see only chess",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const a=await desktop.newPage(),b=await mobile.newPage();
 try {
  for(const p of [a,b]) {
   await p.goto("/",{waitUntil:"domcontentloaded"});
   await expect(p.getByRole("heading",{name:"bored?"})).toBeVisible();
   await p.getByRole("button",{name:/Let's be bored together/}).click();
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("button",{name:/Enter the lounge/}).click();
   await expect(p).toHaveURL(/\/lounge/);
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  // The composer must fit on the initial desktop screen without scrolling.
  for(const size of [{width:1440,height:900},{width:1024,height:600}]){
   await a.setViewportSize(size);
   await expect.poll(()=>a.evaluate(()=>{
    const box=document.querySelector("#chat-message")!.getBoundingClientRect();
    return box.top>=0&&box.bottom<=window.innerHeight&&document.documentElement.scrollWidth<=window.innerWidth;
   })).toBe(true);
  }
  await a.setViewportSize({width:1440,height:900});

  await a.getByRole("combobox",{name:"Chat message"}).fill("Hello from desktop");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.getByText("Hello from desktop")).toBeVisible();
  await a.getByRole("combobox",{name:"Chat message"}).fill("A second message");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.locator("article.grouped").filter({hasText:"A second message"})).toBeVisible();
  await b.getByRole("navigation",{name:"Room navigation"}).getByRole("button",{name:"Activities"}).click();
  await expect(b.getByRole("heading",{name:"Chess",exact:true})).toBeVisible();
  await expect(b.getByRole("tab",{name:"Daily world"})).toHaveCount(0);
  await expect(b.getByRole("button",{name:/Memory Garden/})).toHaveCount(0);
  const widths=await b.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:window.innerWidth}));
  expect(widths.scroll).toBeLessThanOrEqual(widths.viewport);
  await b.reload();await expect(b.getByText("Hello from desktop")).toBeVisible();
 } finally {await desktop.close();await mobile.close();}
});

test("a delayed chat confirmation preserves a new draft and prevents duplicate submissions", async ({page}) => {
  const release = Promise.withResolvers<void>();
  await page.routeWebSocket(/\/socket\.io\//, socket => {
    const server = socket.connectToServer();
    server.onMessage(async frame => {
      // Socket.IO acknowledgments over Engine.IO start with 43.
      if (typeof frame === "string" && frame.startsWith("43")) await release.promise;
      socket.send(frame);
    });
  });
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input = page.getByRole("combobox",{name:"Chat message"});
  await input.fill("First draft");
  await input.press("Enter");
  await expect(page.getByText("First draft",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Sending…"})).toBeDisabled();
  await input.press("Enter");
  await input.fill("Second draft");
  release.resolve();
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeEnabled();
  await expect(input).toHaveValue("Second draft");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(page.getByText("Second draft",{exact:true})).toBeVisible();
  await expect(page.getByText("First draft",{exact:true})).toHaveCount(1);
});

test("general chat stays usable while an older room server is updating", async ({page}) => {
  let legacySnapshots=0;
  function asLegacy(frame:string) {
    if(!frame.startsWith('42["room:state",')) return frame;
    const packet=JSON.parse(frame.slice(2));
    delete packet[1].channel;
    delete packet[1].mentionable;
    legacySnapshots++;
    return "42"+JSON.stringify(packet);
  }
  // The first snapshot can arrive over HTTP polling before the WebSocket upgrade.
  await page.route(/\/socket\.io\/\?.*transport=polling/, async route => {
    if(route.request().method()!=="GET" || !new URL(route.request().url()).searchParams.has("sid")) return route.continue();
    const response=await route.fetch();
    const body=(await response.text()).split("\x1e").map(asLegacy).join("\x1e");
    await route.fulfill({response,body});
  });
  await page.routeWebSocket(/\/socket\.io\//, socket => {
    const server=socket.connectToServer();
    server.onMessage(frame => socket.send(typeof frame==="string" ? asLegacy(frame) : frame));
  });
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  expect(legacySnapshots).toBeGreaterThan(0);
  const input=page.getByRole("combobox",{name:"Chat message"});
  await expect(input).toBeEnabled();
  await input.fill("General stays available");
  await input.press("Enter");
  await expect(page.locator("article.own-message").getByText("General stays available",{exact:true})).toBeVisible();
  await page.getByRole("tab",{name:"18+ chat"}).click();
  await expect(page.getByText("18+ chat is updating. Please try again in a moment.")).toBeVisible();
  await expect(page.getByRole("dialog",{name:"18+ chat"})).toHaveCount(0);
});

test("a second tab pauses the first, with manual reconnect and draft recovery", async ({page,context}) => {
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input = page.getByRole("combobox",{name:"Chat message"});
  await input.fill("Saved in this tab");
  const second = await context.newPage();
  await second.goto("/lounge");
  await expect(second.getByText("Live",{exact:true})).toBeVisible();
  await expect(page.getByText("Offline",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeDisabled();
  await page.getByRole("button",{name:"Reconnect"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  await expect(input).toHaveValue("Saved in this tab");
});

test("mobile gallery recovers from failed and malformed responses without losing navigation", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  let unavailable = true;
  await page.route("**/api/gallery", route => unavailable
    ? route.fulfill({status: 503, json: {error: "Unavailable"}})
    : route.fulfill({json: {days: []}}));
  await page.route("**/api/stats", route => unavailable
    ? route.fulfill({json: {visitors: 1}})
    : route.fulfill({json: {visitors: 6, contributions: 3, activities: 1, seconds: 600, countries: []}}));
  await page.goto("/gallery");
  await expect(page.getByRole("button", {name: "Retry summary"})).toBeVisible({timeout: 15000});
  await expect(page.getByRole("button", {name: "Try again"})).toBeVisible();
  unavailable = false;
  await page.getByRole("button", {name:"Retry summary"}).click();
  await page.getByRole("button", {name:"Try again"}).click();
  await expect(page.getByRole("link", {name: "Visit the lounge"})).toBeVisible();
  await expect(page.getByRole("region", {name: "Room summary"})).toContainText("Minutes together");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("phone navigation keeps chat, invite, and activities usable without overflow", async ({browser}) => {
 const context=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 try {
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByRole("combobox",{name:"Chat message"})).toBeVisible();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const nav=page.getByRole("navigation",{name:"Room navigation"});
  await expect(nav.getByRole("button",{name:"Chat"})).toHaveAttribute("aria-pressed","true");
  await expect(nav).toBeInViewport({ratio:1});
  const composer=page.locator(".chat-form .compose");
  await expect(composer).toBeInViewport({ratio:1});
  expect(await composer.evaluate(el=>el.getBoundingClientRect().bottom <= document.querySelector(".mobile-room-nav")!.getBoundingClientRect().top)).toBe(true);
  await page.getByRole("combobox",{name:"Chat message"}).fill("My unsent mobile draft");
  await nav.getByRole("button",{name:"Lounge"}).click();
  await expect(page.getByRole("img",{name:/pixel art café/})).toBeVisible();
  await nav.getByRole("button",{name:"Activities"}).click();
  await expect(page.getByRole("heading",{name:"Chess",exact:true})).toBeVisible();
  await expect(page.getByRole("tab",{name:"Daily world"})).toHaveCount(0);
  await expect(page.getByRole("link",{name:/Neal|Zooniverse/i})).toHaveCount(0);
  await nav.getByRole("button",{name:"Chat"}).click();
  await expect(page.getByRole("combobox",{name:"Chat message"})).toHaveValue("My unsent mobile draft");
  await page.setViewportSize({width:320,height:380});
  await expect(page.locator(".lounge-shell")).toHaveAttribute("data-compact","true");
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 } finally {await context.close();}
});

test("returning guests re-enter directly and can report, block and unblock from the phone",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const a=await desktop.newPage(), b=await mobile.newPage();
 try {
  for(const p of [a,b]){
   await p.goto("/");
   await p.getByRole("button",{name:/Let's be bored together/}).click();
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("button",{name:"Enter the lounge"}).click();
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await a.getByRole("combobox",{name:"Chat message"}).fill("A message for the moderation flow");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  const message=b.locator("article").filter({hasText:"A message for the moderation flow"});
  await expect(message).toBeVisible();
  await message.locator("summary").click();
  await message.getByRole("button",{name:"Report",exact:true}).click();
  await expect(b.getByRole("dialog",{name:"Report a message"})).toBeVisible();
  await b.getByLabel("Report reason").fill("Testing the report flow");
  await b.getByRole("button",{name:"Send report"}).click();
  await expect(b.getByText("Report sent for review")).toBeVisible();
  await message.locator("summary").click();
  await message.getByRole("button",{name:"Block",exact:true}).click();
  await expect(message).toHaveCount(0);
  await b.getByRole("button",{name:"Your guest"}).click();
  await b.getByText("Blocked guests (1)",{exact:true}).click();
  await b.getByRole("button",{name:"Unblock",exact:true}).click();
  await b.getByRole("button",{name:"Close guest settings"}).click();
  await expect(message).toBeVisible();
  await b.goto("/");
  await b.getByRole("button",{name:/Let's be bored together/}).click();
  await expect(b).toHaveURL(/\/lounge/);
  await expect(b.getByText("Live",{exact:true})).toBeVisible();
  await expect(b.getByRole("dialog")).toHaveCount(0);
 }finally{await desktop.close();await mobile.close();}
});

test("quiet rooms contain only real public chat and preserve the guest draft",async({browser})=>{
 const mobile=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const a=await mobile.newPage(),b=await desktop.newPage();
 async function enter(p:typeof a){
  await p.goto("/lounge");
  await p.getByLabel("I am 18 or older.").check();await p.getByLabel(/I accept the/).check();
  await p.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(p.getByText("Live",{exact:true})).toBeVisible();
 }
 try {
  await enter(a);await expect(a.getByText("1 / 40 here")).toBeVisible();
  await a.getByRole("combobox",{name:"Chat message"}).fill("A public draft, not sent");
  await expect(a.getByRole("region",{name:"General chat"})).toBeVisible();
  await expect(a.getByRole("button",{name:/Chat with Miso/})).toHaveCount(0);
  await enter(b);
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  await expect(b.getByRole("log",{name:"Chat history"})).not.toContainText("A public draft, not sent");
  await expect(a.getByRole("combobox",{name:"Chat message"})).toHaveValue("A public draft, not sent");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.getByText("A public draft, not sent",{exact:true})).toBeVisible();
  expect(await a.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 }finally{await mobile.close();await desktop.close();}
});


test("guests pick permanent nicknames and recover on the same browser",async({browser})=>{
 const aContext=await browser.newContext({viewport:{width:1440,height:900}});
 const bContext=await browser.newContext({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
 const a=await aContext.newPage(),b=await bContext.newPage();
 try {
  for(const p of [a,b]){
   await p.goto("/lounge");
   await p.getByRole("textbox",{name:"Display name (optional)"}).fill("Alex");
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  await b.getByRole("button",{name:"Your guest"}).click();
  await expect(b.getByRole("textbox",{name:"Nickname"})).toHaveValue("Alex 2");
  await expect(b.getByRole("textbox",{name:"Nickname"})).toHaveAttribute("readonly", "");
  const before=await b.evaluate(async()=> (await (await fetch("/api/session")).json()).guest.id);
  await b.getByRole("button",{name:"Save guest"}).click();
  await expect(b.getByRole("dialog")).toHaveCount(0);
  await bContext.clearCookies();
  await b.reload();await expect(b.getByText("Live",{exact:true})).toBeVisible();
  expect(await b.evaluate(async()=> (await (await fetch("/api/session")).json()).guest.id)).toBe(before);
  await b.getByRole("button",{name:"Your guest"}).click();
  await expect(b.getByRole("textbox",{name:"Nickname"})).toHaveValue("Alex 2");
  await expect(b.getByRole("textbox",{name:"Permanent friend code"})).toHaveCount(0);
  expect(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 }finally{await aContext.close();await bContext.close();}
});

test("two browsers accept friendship and exchange encrypted Unicode DMs on desktop and phone",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}}),mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const a=await desktop.newPage(),b=await mobile.newPage();
 try {
  for(const p of [a,b]){await p.goto("/lounge");await p.getByLabel("I am 18 or older.").check();await p.getByLabel(/I accept the/).check();await p.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();await expect(p.getByText("Live",{exact:true})).toBeVisible();await p.getByRole("tab",{name:"Friends"}).click();await expect(p.getByText(/Private encryption ready/)).toBeVisible();}
  await expect(a.getByRole("textbox",{name:/friend code/i})).toHaveCount(0);
  await a.locator(".friend-quick-add").click();await expect(b.getByRole("button",{name:"Accept",exact:true})).toBeVisible();await b.getByRole("button",{name:"Accept",exact:true}).click();
  await expect(a.getByRole("button",{name:"Chat",exact:true})).toBeVisible();await a.getByRole("button",{name:"Chat",exact:true}).click();await b.locator(".friends-panel").getByRole("button",{name:"Chat",exact:true}).click();
  await expect(a.getByText(/End-to-end encrypted/)).toBeVisible();await expect(b.getByText(/End-to-end encrypted/)).toBeVisible();
  await a.getByRole("textbox",{name:"Private message"}).fill("hello from a friend नमस्ते");await a.getByRole("button",{name:"Send",exact:true}).click();await expect(b.getByText("hello from a friend नमस्ते")).toBeVisible();
  await mobile.clearCookies();await b.reload();await expect(b.getByText("Live",{exact:true})).toBeVisible();await b.getByRole("tab",{name:"Friends"}).click();await b.locator(".friends-panel").getByRole("button",{name:"Chat",exact:true}).click();await expect(b.getByText("hello from a friend नमस्ते")).toBeVisible();
  const privateInput=b.getByRole("textbox",{name:"Private message"});await privateInput.focus();await privateInput.fill("mobile reply");await b.setViewportSize({width:390,height:385});await expect(b.locator(".lounge-shell")).toHaveAttribute("data-keyboard","open");
  await expect.poll(async()=>b.evaluate(()=>Math.abs(window.visualViewport!.offsetTop+window.visualViewport!.height-document.querySelector(".friends-panel .compose")!.getBoundingClientRect().bottom))).toBeLessThan(24);
  await privateInput.press("Enter");await expect(a.getByText("mobile reply",{exact:true})).toBeVisible();await privateInput.blur();await b.setViewportSize({width:390,height:844});
  expect(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  b.once("dialog",d=>d.accept());await b.getByRole("button",{name:"Block",exact:true}).click();await expect(a.getByText("No friends yet.")).toBeVisible();
 }finally{await desktop.close();await mobile.close();}
});

test("Android keyboard viewport keeps chat composer at visible bottom",async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const page=await context.newPage();
 try{
  await page.goto("/lounge");await page.getByLabel("I am 18 or older.").check();await page.getByLabel(/I accept the/).check();await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input=page.getByRole("combobox",{name:"Chat message"});await input.focus();await input.fill("typing on Android");
  // Mimic a keyboard that reduces the layout viewport.
  await page.setViewportSize({width:390,height:385});await expect(page.locator(".lounge-shell")).toHaveAttribute("data-keyboard","open");
  const check=async()=>page.evaluate(()=>{const composer=document.querySelector(".chat-form .compose")!.getBoundingClientRect();const history=document.querySelector(".message-scroll")!.getBoundingClientRect();const vv=window.visualViewport!;const bottom=vv.offsetTop+vv.height;return {bottomGap:bottom-composer.bottom,top:composer.top-vv.offsetTop,history:history.height,overflow:document.documentElement.scrollWidth>window.innerWidth};});
  await expect.poll(async()=>{const r=await check();return r.bottomGap>=0&&r.bottomGap<24;}).toBe(true);
  let rect=await check();expect(rect.bottomGap).toBeGreaterThanOrEqual(0);expect(rect.bottomGap).toBeLessThan(24);expect(rect.top).toBeGreaterThan(0);expect(rect.history).toBeGreaterThan(60);expect(rect.overflow).toBe(false);
  // Mimic Android overlay/pan keyboards which expose a nonzero visual viewport offset.
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{const vv=window.visualViewport!;Object.defineProperty(vv,"height",{configurable:true,get:()=>385});Object.defineProperty(vv,"offsetTop",{configurable:true,get:()=>150});vv.dispatchEvent(new Event("resize"));vv.dispatchEvent(new Event("scroll"));});await expect(page.locator(".lounge-shell")).toHaveAttribute("data-keyboard","open");
  await expect.poll(async()=>Math.abs((await check()).bottomGap)).toBeLessThan(24);
  await input.press("Enter");await expect(page.getByText("typing on Android",{exact:true})).toBeVisible();
  await page.evaluate(()=>{const vv=window.visualViewport!;Reflect.deleteProperty(vv,"height");Reflect.deleteProperty(vv,"offsetTop");(document.activeElement as HTMLElement)?.blur();vv.dispatchEvent(new Event("resize"));});
  await expect(page.locator(".lounge-shell")).toHaveAttribute("data-keyboard","closed");await expect(page.getByRole("navigation",{name:"Room navigation"})).toBeVisible();
 }finally{await context.close();}
});

test("embedded Android browser restores chat after stale keyboard viewport and keeps the composer reachable",async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:740},hasTouch:true,isMobile:true});const page=await context.newPage();
 try{
  await page.goto("/lounge");await page.getByLabel("I am 18 or older.").check();await page.getByLabel(/I accept the/).check();await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input=page.getByRole("combobox",{name:"Chat message"});
  const check=()=>page.evaluate(()=>{
   const rect=document.querySelector<HTMLInputElement>("#chat-message")!.getBoundingClientRect();
   const history=document.querySelector(".message-scroll")!.getBoundingClientRect();
   const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
   return {history:history.height,visible:rect.top>=0&&rect.bottom<=window.innerHeight&&hit?.id==="chat-message",bottom:rect.bottom,layout:window.innerHeight};
  });
  await expect.poll(async()=>{const r=await check();return r.visible&&r.history>=95;}).toBe(true);
  // A mobile in-app browser can keep reporting the keyboard's previous visual
  // size/offset even after the actual layout viewport has recovered.
  await input.focus();await input.fill("Draft survives the keyboard");
  await page.evaluate(()=>{const vv=window.visualViewport!;Object.defineProperty(vv,"height",{configurable:true,get:()=>481});Object.defineProperty(vv,"offsetTop",{configurable:true,get:()=>156});vv.dispatchEvent(new Event("resize"));});
  await expect(page.locator(".lounge-shell")).toHaveAttribute("data-keyboard","open");
  await input.blur();
  await expect(page.locator(".lounge-shell")).toHaveAttribute("data-keyboard","closed");
  await expect.poll(async()=>{const r=await check();return r.visible&&r.history>=95&&r.bottom>r.layout-100;}).toBe(true);
  await expect(input).toHaveValue("Draft survives the keyboard");
  await page.evaluate(()=>{const vv=window.visualViewport!;Reflect.deleteProperty(vv,"height");Reflect.deleteProperty(vv,"offsetTop");vv.dispatchEvent(new Event("resize"));});
  // Real short embedded viewport (browser chrome consumes extra space).
  for(const size of [{width:390,height:481},{width:320,height:570}]){
   await page.setViewportSize(size);
   await expect.poll(async()=>{const r=await check();return r.visible&&r.history>=95;}).toBe(true);
  }
  await input.press("Enter");await expect(page.getByText("Draft survives the keyboard",{exact:true})).toBeVisible();
  await page.getByRole("tab",{name:"Friends"}).click();await expect(page.getByRole("heading",{name:"Friends",exact:true})).toBeVisible();await expect(page.getByText(/Private encryption ready/)).toBeVisible();
  await page.getByRole("tab",{name:"General"}).click();await expect.poll(async()=>{const r=await check();return r.visible&&r.history>=95;}).toBe(true);
 }finally{await context.close();}
});

test("mobile feedback is optional, private, and receives a success acknowledgement",async({browser})=>{
 const context=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 try{
  await page.goto("/");
  await page.getByRole("button",{name:/Let's be bored together/}).click();
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("button",{name:/Enter the lounge/}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"What should we improve?"}).click();
  const dialog=page.getByRole("dialog",{name:"What should we improve?"});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button",{name:"Send feedback"})).toBeDisabled();
  await dialog.getByLabel("Your suggestion").fill("A little more room for games");
  await dialog.getByRole("button",{name:"Send feedback"}).click();
  await expect(page.getByRole("dialog",{name:"Thanks for your feedback!"})).toBeVisible();
  await page.getByRole("button",{name:"Back to the café"}).click();
  await expect(page.getByRole("combobox",{name:"Chat message"})).toBeVisible();
  await expect(page.getByRole("log")).not.toContainText("A little more room for games");
 }finally{await context.close();}
});

test("mentions and the opt-in 18+ channel work without mixing drafts or histories",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1200,height:850}});
 const mobile=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const a=await desktop.newPage(),b=await mobile.newPage();
 try{
  for(const [page,name] of [[a,"Alice"],[b,"Bob Two"]] as const){
   await page.goto("/lounge");
   await page.getByLabel("Display name (optional)").fill(name);
   await page.getByLabel("I am 18 or older.").check();await page.getByLabel(/I accept the/).check();
   await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
   await expect(page.getByText("Live",{exact:true})).toBeVisible();
  }
  const inputA=a.getByRole("combobox",{name:"Chat message"}),inputB=b.getByRole("combobox",{name:"Chat message"});
  await inputA.fill("Hello @Bo");
  await a.getByRole("listbox",{name:"People to mention"}).getByRole("option",{name:"Bob Two"}).click();
  await expect(inputA).toHaveValue("Hello @Bob Two ");
  await inputA.fill("Hello @Bob Two!");await inputA.press("Enter");
  await expect(b.getByText("Alice mentioned you",{exact:true})).toBeVisible();
  await expect(b.locator("article.mentioned-you").filter({hasText:"Hello @Bob Two!"})).toBeVisible();

  await b.getByRole("tab",{name:"18+ chat"}).click();
  await expect(b.getByRole("dialog",{name:"18+ chat"})).toBeVisible();
  await b.getByRole("button",{name:"Cancel",exact:true}).click();
  await expect(b.getByRole("region",{name:"General chat"})).toBeVisible();
  await b.getByRole("tab",{name:"18+ chat"}).click();
  await b.getByRole("button",{name:/I’m 18 or older/}).click();
  await expect(b.getByRole("region",{name:"18+ chat"})).toBeVisible();
  await expect(b.getByRole("log",{name:"Chat history"})).not.toContainText("Hello @Bob Two!");
  await inputB.fill("18+ channel test");await inputB.press("Enter");
  await expect(b.getByText("18+ channel test",{exact:true})).toBeVisible();
  await expect(a.getByRole("log",{name:"Chat history"})).not.toContainText("18+ channel test");

  await inputA.fill("Draft for general");
  await a.getByRole("tab",{name:"18+ chat"}).click();
  await a.getByRole("button",{name:/I’m 18 or older/}).click();
  await expect(a.getByText("18+ channel test",{exact:true})).toBeVisible();
  await expect(inputA).toHaveValue("");await inputA.fill("Draft for adult chat");
  await a.getByRole("tab",{name:"General"}).click();
  await expect(inputA).toHaveValue("Draft for general");
  await a.getByRole("tab",{name:"18+ chat"}).click();
  await expect(inputA).toHaveValue("Draft for adult chat");

  await b.getByRole("tab",{name:"General"}).click();
  await inputB.focus();await inputB.fill("@Ali");
  // Alice is still in 18+ chat and must not be suggested across channels.
  await expect(b.getByRole("option",{name:"Alice"})).toHaveCount(0);
  await a.getByRole("tab",{name:"General"}).click();
  await expect(a.getByRole("region",{name:"General chat"})).toBeVisible();
  await pageResizeAndCheck();
  async function pageResizeAndCheck(){
   await b.setViewportSize({width:320,height:380});
   await expect(b.locator(".lounge-shell")).toHaveAttribute("data-keyboard","open");
   await expect(b.getByRole("listbox",{name:"People to mention"})).toBeVisible();
   await b.getByRole("option",{name:"Alice"}).click();
   await expect(inputB).toHaveValue("@Alice ");
   expect(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }
 }finally{await desktop.close();await mobile.close();}
});

test("two guests play chess across desktop and mobile while the chat stays available",async({browser})=>{
 // Separate simulated client IPs avoid exhausting the production per-IP join limit across the suite.
 const desktop=await browser.newContext({viewport:{width:1440,height:900},extraHTTPHeaders:{"x-forwarded-for":"192.0.2.10"}});
 const mobile=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true,extraHTTPHeaders:{"x-forwarded-for":"192.0.2.11"}});
 const spectator=await browser.newContext({viewport:{width:1024,height:768},extraHTTPHeaders:{"x-forwarded-for":"192.0.2.12"}});
 const a=await desktop.newPage(),b=await mobile.newPage(),c=await spectator.newPage();
 try{
  for(const page of [a,b,c]){
   await page.goto("/");
   await page.getByRole("button",{name:/Let's be bored together/}).click();
   await page.getByLabel("I am 18 or older.").check();
   await page.getByLabel(/I accept the/).check();
   await page.getByRole("button",{name:/Enter the lounge/}).click();
   await expect(page.getByText("Live",{exact:true})).toBeVisible();
  }
  await a.getByRole("button",{name:"Play chess"}).click();
  await expect(a.getByText("Waiting for someone to join…")).toBeVisible();
  await b.getByRole("button",{name:/wants to play chess/}).click();
  await b.getByRole("button",{name:"Join game"}).click();
  await expect(a.getByText("Your move.",{exact:true})).toBeVisible();
  await expect(c.getByText("Two people are playing. You’re watching.")).toBeVisible();
  const boardA=a.getByRole("group",{name:"Chess board"}),boardB=b.getByRole("group",{name:"Chess board"});
  await boardA.getByRole("button",{name:"White pawn on e2"}).click();
  await boardA.getByRole("button",{name:/Empty square on e4/}).click();
  await expect(boardB.getByRole("button",{name:"White pawn on e4"})).toBeVisible();
  await expect(c.getByRole("group",{name:"Chess board"}).getByRole("button",{name:"White pawn on e4"})).toBeDisabled();
  await a.getByRole("combobox",{name:"Chat message"}).fill("Good game!");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await b.getByRole("navigation",{name:"Room navigation"}).getByRole("button",{name:"Chat"}).click();
  await expect(b.getByText("Good game!",{exact:true})).toBeVisible();
  await b.getByRole("navigation",{name:"Room navigation"}).getByRole("button",{name:"Activities"}).click();
  await boardB.getByRole("button",{name:"Black pawn on e7"}).click();
  await boardB.getByRole("button",{name:/Empty square on e5/}).click();
  await expect(boardA.getByRole("button",{name:"Black pawn on e5"})).toBeVisible();
  const widths=await b.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:window.innerWidth}));
  expect(widths.scroll).toBeLessThanOrEqual(widths.viewport);
  b.once("dialog",dialog=>dialog.accept());
  await b.getByRole("button",{name:"Resign"}).click();
  await expect(a.getByText("White wins by resignation.")).toBeVisible();
  await b.getByRole("navigation",{name:"Room navigation"}).getByRole("button",{name:"Chat"}).click();
  await expect(b.getByRole("combobox",{name:"Chat message"})).toBeVisible();
 }finally{await desktop.close();await mobile.close();await spectator.close();}
});

test("the mobile entry guide can be dismissed and the call to action fits on screen", async ({page})=>{
 await page.setViewportSize({width:320,height:568});
 await page.goto("/");
 const guide=page.getByRole("button",{name:"How it works"});
 await guide.click();
 const dialog=page.getByRole("dialog",{name:"How it works"});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole("link",{name:"community rules"})).toHaveAttribute("href","/guidelines");
 await page.keyboard.press("Escape");
 await expect(dialog).toBeHidden();
 await expect(guide).toBeFocused();
 await expect(page.getByRole("button",{name:/Let's be bored together/})).toBeInViewport({ratio:1});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
