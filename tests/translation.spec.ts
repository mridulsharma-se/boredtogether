import {test,expect} from "@playwright/test";

test("incoming messages follow the device language and can show the original",async({browser})=>{
 const senderContext=await browser.newContext({extraHTTPHeaders:{"x-forwarded-for":"192.0.2.91"}});
 const readerContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,extraHTTPHeaders:{"x-forwarded-for":"192.0.2.92"}});
 const sender=await senderContext.newPage(),reader=await readerContext.newPage();
 try{
  await reader.addInitScript(()=>{
   const simulated=window as unknown as {testLanguage:string;detectorReady:boolean;translatorReady:boolean;LanguageDetector:unknown;Translator:unknown};
   simulated.testLanguage="en-IN";
   simulated.detectorReady=false;simulated.translatorReady=false;
   Object.defineProperty(navigator,"languages",{configurable:true,get:()=>[simulated.testLanguage]});
   Object.defineProperty(navigator,"language",{configurable:true,get:()=>simulated.testLanguage});
   simulated.LanguageDetector={availability:async()=>simulated.detectorReady?"available":"downloadable",create:async()=>{simulated.detectorReady=true;return {detect:async()=>[{detectedLanguage:"fr",confidence:1}]};}};
   simulated.Translator={availability:async()=>simulated.translatorReady?"available":"downloadable",create:async(options:{targetLanguage:string})=>{simulated.translatorReady=true;return {translate:async(text:string)=>"["+options.targetLanguage+"] "+text};}};
  });
  for(const page of [sender,reader]){
   await page.goto("/lounge");
   await page.getByLabel("I am 18 or older.").check();
   await page.getByLabel(/I accept the/).check();
   await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
   await expect(page.getByText("Live",{exact:true})).toBeVisible();
  }
  await sender.getByRole("combobox",{name:"Chat message"}).fill("Bonjour mon ami");
  await sender.getByRole("button",{name:"Send",exact:true}).click();
  await sender.getByRole("combobox",{name:"Chat message"}).fill("Bonjour encore");
  await sender.getByRole("button",{name:"Send",exact:true}).click();
  const message=reader.locator("article").filter({hasText:"Bonjour mon ami"});
  const another=reader.locator("article").filter({hasText:"Bonjour encore"});
  await expect(message.getByRole("button",{name:"Translate",exact:true})).toBeVisible();
  await expect(another.getByRole("button",{name:"Translate",exact:true})).toBeVisible();
  await message.getByRole("button",{name:"Translate",exact:true}).click();
  await expect(message.getByText("[en] Bonjour mon ami",{exact:true})).toBeVisible();
  await expect(another.getByText("[en] Bonjour encore",{exact:true})).toBeVisible();
  await expect(message.getByText("[en] Bonjour mon ami",{exact:true})).toHaveAttribute("lang","en-IN");
  await message.getByRole("button",{name:"Translated locally · Original"}).click();
  await expect(message.getByText("Bonjour mon ami",{exact:true})).toBeVisible();
  await expect(message.getByText("Bonjour mon ami",{exact:true})).toHaveAttribute("dir","auto");
  await message.getByRole("button",{name:"Show translation"}).click();
  await reader.evaluate(()=>{
   (window as unknown as {testLanguage:string}).testLanguage="es-ES";
   window.dispatchEvent(new Event("languagechange"));
  });
  await expect(message.getByText("[es] Bonjour mon ami",{exact:true})).toBeVisible();
  await expect(message.getByText("[es] Bonjour mon ami",{exact:true})).toHaveAttribute("lang","es-ES");
  await reader.getByRole("combobox",{name:"Chat message"}).fill("Bonjour de moi");
  await reader.getByRole("button",{name:"Send",exact:true}).click();
  await expect(reader.getByText("[es] Bonjour de moi",{exact:true})).toBeVisible();
 }finally{
  await senderContext.close();
  await readerContext.close();
 }
});
