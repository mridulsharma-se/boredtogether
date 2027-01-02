import test from "node:test";
import assert from "node:assert/strict";
import {baseLanguage,onTranslationReady,translateLocal,translationSupported} from "../lib/translation";

test("device language tags are reduced to their base language",()=>{
 assert.equal(baseLanguage("en-IN"),"en");
 assert.equal(baseLanguage("pt-BR"),"pt");
 assert.equal(baseLanguage("zh-Hant-TW"),"zh");
});

test("on-device translation automatically targets selected device language and fails safely",async()=>{
 const g=globalThis as Record<string,unknown>;
 const oldDetector=g.LanguageDetector,oldTranslator=g.Translator;
 let notifications=0;const unsubscribe=onTranslationReady(()=>notifications++);
 try{
  delete g.LanguageDetector;delete g.Translator;
  assert.equal(translationSupported(),false);
  assert.deepEqual(await translateLocal("bonjour","en-IN"),{status:"unavailable"});
  const pairs:unknown[]=[];
  g.LanguageDetector={availability:async()=>"available",create:async()=>({detect:async(text:string)=>[{detectedLanguage:text==="hello"?"en":"fr",confidence:1}]})};
  g.Translator={availability:async(options:unknown)=>{pairs.push(options);return "available";},create:async()=>({translate:async()=>"hello"})};
  assert.equal(translationSupported(),true);
  assert.deepEqual(await translateLocal("bonjour","en-IN",false,true),{status:"translated",text:"hello"});
  assert.deepEqual(pairs,[{sourceLanguage:"fr",targetLanguage:"en"}]);
  assert.deepEqual(await translateLocal("hello","en-IN",false,true),{status:"same"});
  assert.equal(notifications,2);
 }finally{unsubscribe();if(oldDetector===undefined)delete g.LanguageDetector;else g.LanguageDetector=oldDetector;if(oldTranslator===undefined)delete g.Translator;else g.Translator=oldTranslator;}
});
