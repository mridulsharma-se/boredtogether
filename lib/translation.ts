// The browser's language models run locally; this module never sends text to a network API.
type Availability="available"|"downloadable"|"downloading"|"unavailable";
type Detector={detect(text:string):Promise<{detectedLanguage:string;confidence:number}[]>};
type TranslatorInstance={translate(text:string):Promise<string>;destroy?:()=>void};
type NativeAPI={LanguageDetector?:{availability():Promise<Availability>;create():Promise<Detector>};Translator?:{availability(options:{sourceLanguage:string;targetLanguage:string}):Promise<Availability>;create(options:{sourceLanguage:string;targetLanguage:string}):Promise<TranslatorInstance>}};
function api(){return globalThis as unknown as NativeAPI;}
export function translationSupported(){return !!api().LanguageDetector&&!!api().Translator;}
export function deviceLanguage(){return (typeof navigator!=="undefined"?(navigator.languages?.[0]||navigator.language):"en")||"en";}
export function languageName(language:string){try{return new Intl.DisplayNames([language],{type:"language"}).of(language)||language;}catch{return language;}}
export function baseLanguage(language:string){try{const locale=new Intl.Locale(language);if(locale.language==="zh"&&(locale.script==="Hant"||(!locale.script&&["TW","HK","MO"].includes(locale.region??""))))return "zh-Hant";return locale.language;}catch{return language.split("-")[0].toLowerCase();}}
let detector:Promise<Detector>|undefined;
const translators=new Map<string,Promise<TranslatorInstance>>();
const readyListeners=new Set<()=>void>();
let readyVersion=0;
export function onTranslationReady(listener:()=>void){readyListeners.add(listener);return()=>{readyListeners.delete(listener);};}
export function translationReadyVersion(){return readyVersion;}
function announceReady(){readyVersion++;for(const listener of readyListeners)listener();}
export type TranslationResult={status:"translated"|"same"|"download"|"unavailable"|"unknown";text?:string};
const cache=new Map<string,TranslationResult>();
let queue=Promise.resolve();
export async function translateLocal(text:string,target:string,allowDownload=false,privateText=false):Promise<TranslationResult>{
 if(!translationSupported())return {status:"unavailable"};
 if(text.trim().length<2)return {status:"unknown"};
 const t=baseLanguage(target), cacheId=t+"\0"+text;
 if(!privateText&&cache.has(cacheId))return cache.get(cacheId)!;
 const run=async():Promise<TranslationResult>=>{
  const remember=(value:TranslationResult)=>{if(!privateText){if(cache.size>=300)cache.delete(cache.keys().next().value!);cache.set(cacheId,value);}return value;};
  const {LanguageDetector,Translator}=api();if(!LanguageDetector||!Translator)return {status:"unavailable"};
  if(!detector){const a=await LanguageDetector.availability();if(!detector){if(a==="unavailable")return {status:"unavailable"};if(a!=="available"&&!allowDownload)return {status:"download"};detector=LanguageDetector.create().then(value=>{announceReady();return value;}).catch(error=>{detector=undefined;throw error;});}}
  const detected=(await (await detector).detect(text))[0];
  if(!detected||detected.confidence<.45||detected.detectedLanguage==="und")return remember({status:"unknown"});
  const source=baseLanguage(detected.detectedLanguage);if(source===t)return remember({status:"same"});
  const pairKey=source+":"+t;let instance=translators.get(pairKey);
  if(!instance){const options={sourceLanguage:source,targetLanguage:t};const a=await Translator.availability(options);instance=translators.get(pairKey);if(!instance){if(a==="unavailable")return {status:"unavailable"};if(a!=="available"&&!allowDownload)return {status:"download"};if(translators.size>=4){const first=translators.keys().next().value!;void translators.get(first)?.then(v=>v.destroy?.()).catch(()=>{});translators.delete(first);}instance=Translator.create(options).then(value=>{announceReady();return value;}).catch(error=>{translators.delete(pairKey);throw error;});translators.set(pairKey,instance);}}
  const translated=await (await instance).translate(text);return remember(translated&&translated!==text?{status:"translated",text:translated}:{status:"same"});
 };
 // A gesture can authorize required downloads; automatic requests are serialized.
 if(allowDownload)return run();const result=queue.then(run);queue=result.then(()=>{},()=>{});return result;
}
