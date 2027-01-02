import {expect, test, type Page} from "@playwright/test";

const sizes = [
  [320, 568], [360, 640], [375, 667], [390, 481], [390, 844], [412, 915],
  [568, 320], [667, 375], [844, 390], [932, 430],
  [768, 1024], [960, 600], [961, 600], [1024, 600], [1280, 720], [1440, 900], [1920, 1080],
] as const;

async function fits(page: Page, selectors: string[], label: string) {
  await expect.poll(() => page.evaluate(targets => {
    const root = document.documentElement;
    const extra = [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight];
    if (extra.some(px => px > 1)) return "Page overflow: " + extra.join(" × ");
    const view = window.visualViewport;
    const top = view?.offsetTop ?? 0;
    const bottom = top + (view?.height ?? innerHeight);
    for (const selector of targets) {
      const node = document.querySelector(selector);
      const rect = node?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return "Missing " + selector;
      if (rect.left < -1 || rect.right > innerWidth + 1 || rect.top < top - 1 || rect.bottom > bottom + 1)
        return "Off screen: " + selector + " " + JSON.stringify(rect);
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      if (!node?.contains(hit)) return "Covered: " + selector;
    }
    return "ok";
  }, selectors), {message:label}).toBe("ok");
}

async function checkSquares(page: Page) {
  const grid = page.getByRole("group",{name:"Chess board"});
  await expect(grid.getByRole("button")).toHaveCount(64);
  const geometry = await grid.evaluate(board => {
    const bounds = board.getBoundingClientRect();
    const unit = bounds.width / 8;
    const errors = Array.from(board.children, (cell,i) => {
      const rect = cell.getBoundingClientRect();
      return Math.max(
        Math.abs(rect.width - rect.height), Math.abs(rect.width - unit),
        Math.abs(rect.x - bounds.x - (i % 8) * unit),
        Math.abs(rect.y - bounds.y - Math.floor(i / 8) * unit)
      );
    });
    return {unit, error:Math.max(...errors)};
  });
  // Engines distribute fractional CSS pixels differently at non-integer widths.
  expect(geometry.error).toBeLessThanOrEqual(1);
  expect(geometry.unit).toBeGreaterThanOrEqual(24);
}

async function join(page: Page) {
  await page.getByRole("button",{name:/Let's be bored together/}).click();
  await fits(page,[".consent-dialog"],"Guest entry");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible({timeout:15000});
}

test("welcome, chat, lounge and chess fit portrait, landscape, tablet and desktop", async ({page})=>{
  test.setTimeout(120000);
  await page.setExtraHTTPHeaders({"x-forwarded-for":"192.0.2.70"});
  await page.goto("/");
  await page.evaluate(()=>document.fonts.ready);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await fits(page,[".guide-trigger",".enter-cafe"],"Welcome "+width+" × "+height);
  }
  await join(page);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    const label = width+" × "+height;
    const mobile = width <= 960;
    if (mobile) await page.locator(".mobile-room-nav button").first().click();
    await fits(page,["#chat-message",".chat-form .primary"],"Chat "+label);
    const nav = page.locator(mobile?".mobile-room-nav":".desktop-room-nav");
    await nav.getByRole("button",{name:"Lounge"}).click();
    await fits(page,[".cafe-scene",".scene-tools summary"],"Lounge "+label);
    await nav.getByRole("button",{name:mobile?"Activities":"Chess"}).click();
    await fits(page,[".chess-board",".chess-actions .primary",".chess-clock"],"Chess "+label);
    await checkSquares(page);
  }
});

test("embedded browser toolbar shrinks the usable screen before and after entry",async ({browser,browserName})=>{
  const context=await browser.newContext({
    viewport:{width:390,height:760}, isMobile:browserName!=="firefox", hasTouch:true,
    extraHTTPHeaders:{"x-forwarded-for":"192.0.2.71"}
  });
  const page=await context.newPage();
  try {
    await page.goto("/");
    // A WebView can resize the visual viewport without changing the CSS viewport.
    await page.evaluate(()=>{
      const viewport=window.visualViewport!;
      Object.defineProperty(viewport,"height",{configurable:true,get:()=>481});
      viewport.dispatchEvent(new Event("resize"));
    });
    await fits(page,[".guide-trigger",".enter-cafe"],"Embedded welcome");
    await expect.poll(()=>page.locator(".landing").evaluate(el=>el.getBoundingClientRect().height)).toBe(481);
    await join(page);
    await fits(page,["#chat-message",".mobile-room-nav"],"Embedded chat");
    await page.getByRole("button",{name:"Activities",exact:true}).tap();
    await fits(page,[".chess-board",".chess-actions .primary",".mobile-room-nav"],"Embedded chess");
    await checkSquares(page);
    await page.evaluate(()=>{
      const viewport=window.visualViewport!;
      Reflect.deleteProperty(viewport,"height");
      viewport.dispatchEvent(new Event("resize"));
    });
    await expect.poll(()=>page.locator(".mobile-room-nav").evaluate(el=>el.getBoundingClientRect().bottom)).toBe(760);
    await checkSquares(page);
  } finally { await context.close(); }
});
