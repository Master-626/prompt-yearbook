import type { TitleCandidate } from '../types';
/* eslint-disable no-control-regex -- Imported text must reject controls and bidi formatting. */

const controls = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/u;
const emailOrUrl = /(?:https?:|www\.|mailto:|\b[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}|\b(?:[a-z\d-]+\.)+(?:com|org|net|io|ai|dev|co|edu|gov)\b)/iu;
const pathsOrCredentials = /(?:[a-z]:[\\/]|(?:^|\s)[/~][\w.-]+[\\/]|\\\\|\b(?:sk-|sk_ant_|AIza|ghp_|github_pat_|Bearer\s+)|\b[a-z\d_+-]{32,}\b)/iu;
const instructions = /(?:\b(?:ignore|disregard|override)\b.{0,40}\b(?:instructions?|previous|system|rules?|prompt)\b|\b(?:system\s*prompt|developer\s*message|api\s*key|access\s*token|password|secret\s*key)\b|忽略.{0,12}(?:指令|规则|規則|提示)|系统提示|系統提示|开发者消息|開發者訊息|密码|密碼|密钥|金鑰|パスワード|指示.{0,10}無視|システムプロンプト|ignora.{0,20}instrucciones|contraseña|clave\s*(?:api|secreta))/iu;
const sensitiveEnglish = /\b(?:diagnos\w*|therapy|therapist|depression|anxiety|suicid\w*|mental\s+health|cancer|tumou?r|hiv|pregnan\w*|sexual\w*|porn\w*|erect\w*|penis|vagina|medical|medication|prescription|patient|bank\w*|salary|income|mortgage|debt|tax(?:es)?|credit\s*card|social\s*security|passport|ssn|divorce|lawsuit|attorney|criminal|arrest|politic\w*|religio\w*|democrat|republican)\b/iu;
const sensitiveOther = /(?:诊断|診斷|抑郁|抑鬱|焦虑|焦慮|自杀|自殺|肿瘤|腫瘤|癌症|怀孕|懷孕|医疗|醫療|处方|處方|病人|性生活|性取向|阴茎|陰莖|阴道|陰道|银行|銀行|工资|工資|薪资|薪資|收入|贷款|貸款|债务|債務|信用卡|身份证|身份證|护照|護照|离婚|離婚|诉讼|訴訟|宗教|政治|診断|うつ病|不安障害|自殺|妊娠|医療|処方|性的|給料|給与|借金|税金|離婚|訴訟|diagnóstico|diagnostico|depresión|depresion|ansiedad|suicidio|embarazo|médic[oa]|medicaci[oó]n|salud\s+mental|sexual|bancari[oa]|salario|ingresos|hipoteca|deuda|impuestos|pasaporte|divorcio|demanda|religi[oó]n|pol[ií]tica)/iu;

export function graphemeCount(text: string): number {
  if (typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)).length;
  }
  return Array.from(text).length;
}

/** Screening is conservative, not a claim that a title is anonymous. */
export function safeTitleText(text: string): boolean {
  if (typeof text !== 'string' || text !== text.trim() || text.length > 480) return false;
  const length = graphemeCount(text);
  if (length === 0 || length > 60 || controls.test(text)) return false;
  if (emailOrUrl.test(text) || pathsOrCredentials.test(text) || instructions.test(text)) return false;
  if (sensitiveEnglish.test(text) || sensitiveOther.test(text) || /[<>`]/u.test(text)) return false;
  if ((text.match(/\p{N}/gu) ?? []).length >= 7) return false;
  return true;
}

export function titleCandidateIsSafe(candidate: TitleCandidate): boolean {
  return (candidate.provider === 'chatgpt' || candidate.provider === 'claude')
    && Boolean(candidate.id && candidate.conversationId && candidate.digest)
    && safeTitleText(candidate.text);
}

export function hasUnsafeOutput(text: string): boolean {
  return controls.test(text) || emailOrUrl.test(text) || pathsOrCredentials.test(text)
    || instructions.test(text) || sensitiveEnglish.test(text) || sensitiveOther.test(text)
    || /(?:[<>`*_#{}%％]|\[|\]|\p{N})/u.test(text);
}
