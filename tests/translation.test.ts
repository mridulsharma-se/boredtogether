import test from "node:test";
import assert from "node:assert/strict";
import {baseLanguage,onTranslationReady,translateLocal,translationSupported} from "../lib/translation";

test("device language tags map to supported codes and retain Traditional Chinese",()=>{
 assert.equal(baseLanguage("en-IN"),"en");
 assert.equal(baseLanguage("pt-BR"),"pt");
 assert.equal(baseLanguage("zh-Hant-TW"),"zh-Hant");
 assert.equal(baseLanguage("zh-TW"),"zh-Hant");
 assert.equal(baseLanguage("zh-HK"),"zh-Hant");
 assert.equal(baseLanguage("zh-Hans-CN"),"zh");
});

test("on-device translation automatically targets selected device language and fails safely",async()=>{
 const g=globalThis as Record<string,unknown>;
 const oldDetector=g.LanguageDetector,oldTranslator=g.Translator;
 let notifications=0;const unsubscribe=onTranslationReady(()=>notifications++);
 try{
  delete g.LanguageDetector;delete g.Translator;
  assert.equal(translationSupported(),false);
  assert.deepEqual(await translateLocal("bonjour","en-IN"),{status:"unavailable"});
  const pairs:unknown[]=[];let detectors=0,translators=0;
  g.LanguageDetector={availability:async()=>"available",create:async()=>{detectors++;return {detect:async(text:string)=>[{detectedLanguage:text==="hello"?"en":"fr",confidence:1}]};}};
  g.Translator={availability:async(options:unknown)=>{pairs.push(options);return "available";},create:async()=>{translators++;return {translate:async()=>"hello"};}};
  assert.equal(translationSupported(),true);
  assert.deepEqual(await Promise.all([translateLocal("bonjour","en-IN",true,true),translateLocal("bonsoir","en-IN",true,true)]),[{status:"translated",text:"hello"},{status:"translated",text:"hello"}]);
  assert.ok(pairs.every(pair=>JSON.stringify(pair)===JSON.stringify({sourceLanguage:"fr",targetLanguage:"en"})));
  assert.equal(detectors,1);assert.equal(translators,1);
  assert.deepEqual(await translateLocal("hello","en-IN",false,true),{status:"same"});
  assert.deepEqual(await translateLocal(".","en-IN",false,true),{status:"unknown"});
  assert.equal(notifications,2);
  assert.deepEqual(await translateLocal("bonjour","zh-TW",false,true),{status:"translated",text:"hello"});
  assert.ok(pairs.some(pair=>JSON.stringify(pair)===JSON.stringify({sourceLanguage:"fr",targetLanguage:"zh-Hant"})));
 }finally{unsubscribe();if(oldDetector===undefined)delete g.LanguageDetector;else g.LanguageDetector=oldDetector;if(oldTranslator===undefined)delete g.Translator;else g.Translator=oldTranslator;}
});
