import type { Locale } from '../types';
import type { AiErrorCode } from './errors';

const en = {
  title: 'Add an AI-written note', intro: 'Optional. Your local yearbook is already complete.',
  provider: 'API provider', model: 'Model ID', modelHelp: 'Enter a text model available to your API account. No model list or connection test is requested.',
  base: 'HTTPS API base URL', baseHelp: 'For example, https://api.example.com/v1. We add /chat/completions. The endpoint must allow browser requests.',
  key: 'Your API key', workspace: 'Anthropic workspace ID (if required)', save: 'Save key on this device', forget: 'Forget key',
  saved: 'Key saved on this device.', tabOnly: 'This browser could not save your key. It stays in this tab only.',
  forgotten: 'Key removed from this browser. This does not revoke it with your provider or undo requests already sent.',
  forgetFailed: 'Active key cleared, but this browser blocked removal from storage. Clear site data in browser settings to remove the saved copy.',
  storage: 'A saved key is readable by scripts on this site’s origin, including other projects at master-626.github.io. localStorage is not an encrypted vault.',
  titles: 'Optional title samples', titlesHelp: 'None selected by default. Choose at most three genuine conversation titles. Automatic screening can miss personal details; include only titles you are comfortable sending.',
  noTitles: 'No eligible title samples. Statistics alone work.', selected: '{n} titles selected',
  payload: 'Exactly what will be sent', request: 'Full request (key hidden)', destination: 'Destination: {host}',
  privacy: 'Message bodies, files, arbitrary keywords, dates and account details are excluded. Your key is sent only to the selected API host for authentication.',
  charges: 'Your API provider’s charges and retention policies apply. The host also receives standard network metadata such as your IP address.',
  router: 'OpenRouter and its routed model provider may both process this request.',
  generate: 'Generate note', generating: 'Generating note…', cancel: 'Cancel request', close: 'Close',
  preview: 'Preview your AI-written note', apply: 'Use this note', aggregate: 'AI-written · summary statistics only', withTitles: 'AI-written · statistics + {n} reviewed titles',
  interpretation: 'An interpretation, not a personality assessment.', fill: 'Enter a model and key to prepare the full request. Nothing is sent until you select Generate note.',
  volume: 'Volume comment', rhythm: 'Rhythm comment', themes: 'Themes comment',
};
type Labels = Record<keyof typeof en, string>;
const dictionaries: Record<Locale, Labels> = {
  en,
  'zh-Hans': {
    title: '添加 AI 撰写的评语', intro: '可选功能。你的本地年鉴已经完整。', provider: 'API 服务商', model: '模型 ID',
    modelHelp: '填写你的 API 账户可用的文本模型。不获取模型列表，也不发送连接测试。', base: 'HTTPS API 基础地址',
    baseHelp: '例如 https://api.example.com/v1。应用会添加 /chat/completions。接口必须允许浏览器请求。',
    key: '你的 API 密钥', workspace: 'Anthropic 工作区 ID（如需）', save: '在此设备保存密钥', forget: '忘记密钥', saved: '密钥已保存在此设备。',
    tabOnly: '浏览器无法保存密钥，仅在此标签页保留。', forgotten: '已从此浏览器移除密钥。这不会撤销服务商处的密钥，也无法撤回已发送的请求。',
    forgetFailed: '已清除当前密钥，但浏览器阻止删除已保存的副本。请在浏览器设置中清除此网站的数据。',
    storage: '同一网站来源的脚本（包括 master-626.github.io 的其他项目）可以读取已保存的密钥。localStorage 并非加密保险箱。',
    titles: '可选的对话标题', titlesHelp: '默认不选择。最多选择三个真实对话标题。自动筛查可能遗漏个人信息，请只选择你愿意发送的标题。',
    noTitles: '没有符合条件的标题。仅用统计数据也可以。', selected: '已选择 {n} 个标题', payload: '将发送的确切内容', request: '完整请求（密钥已隐藏）', destination: '接收方：{host}',
    privacy: '不发送消息正文、文件、任意关键词、日期或账户资料。密钥仅作为身份验证发送给所选 API 地址。', charges: '适用服务商的计费和数据保留政策。接收方也会获取 IP 地址等常规网络信息。',
    router: 'OpenRouter 及其路由至的模型服务商都可能处理本次请求。', generate: '生成评语', generating: '正在生成评语…', cancel: '取消请求', close: '关闭',
    preview: '预览 AI 撰写的评语', apply: '使用此评语', aggregate: 'AI 撰写 · 仅统计数据', withTitles: 'AI 撰写 · 统计数据及 {n} 个已审核标题',
    interpretation: '这是一种解读，并非人格评估。', fill: '填写模型和密钥即可预览完整请求。点击“生成评语”前不会发送请求。', volume: '数量评语', rhythm: '节奏评语', themes: '主题评语',
  },
  'zh-Hant': {
    title: '加入 AI 撰寫的評語', intro: '選用功能。你的本機年鑑已經完整。', provider: 'API 服務商', model: '模型 ID',
    modelHelp: '填寫你的 API 帳戶可用的文字模型。不取得模型清單，也不傳送連線測試。', base: 'HTTPS API 基礎網址',
    baseHelp: '例如 https://api.example.com/v1。應用程式會加上 /chat/completions。端點必須允許瀏覽器請求。', key: '你的 API 金鑰',
    workspace: 'Anthropic 工作區 ID（如需）', save: '在此裝置儲存金鑰', forget: '忘記金鑰', saved: '金鑰已儲存在此裝置。', tabOnly: '瀏覽器無法儲存金鑰，僅在此分頁保留。',
    forgotten: '已從此瀏覽器移除金鑰。這不會撤銷服務商處的金鑰，也無法撤回已傳送的請求。', forgetFailed: '已清除目前金鑰，但瀏覽器阻止刪除已儲存的副本。請在瀏覽器設定中清除此網站的資料。',
    storage: '同一網站來源的指令碼（包括 master-626.github.io 的其他專案）可以讀取已儲存的金鑰。localStorage 並非加密保險箱。',
    titles: '選用的對話標題', titlesHelp: '預設不選取。最多選取三個真實對話標題。自動篩查可能遺漏個人資訊，請只選取你願意傳送的標題。', noTitles: '沒有符合條件的標題。僅用統計資料也可以。',
    selected: '已選取 {n} 個標題', payload: '將傳送的確切內容', request: '完整請求（金鑰已隱藏）', destination: '接收方：{host}',
    privacy: '不傳送訊息正文、檔案、任意關鍵詞、日期或帳戶資料。金鑰僅作為身分驗證傳送給所選 API 網址。', charges: '適用服務商的計費與資料保留政策。接收方也會取得 IP 位址等一般網路資訊。',
    router: 'OpenRouter 及其路由至的模型服務商都可能處理本次請求。', generate: '產生評語', generating: '正在產生評語…', cancel: '取消請求', close: '關閉',
    preview: '預覽 AI 撰寫的評語', apply: '使用此評語', aggregate: 'AI 撰寫 · 僅統計資料', withTitles: 'AI 撰寫 · 統計資料及 {n} 個已審核標題',
    interpretation: '這是一種解讀，並非人格評估。', fill: '填寫模型與金鑰即可預覽完整請求。點選「產生評語」前不會傳送請求。', volume: '數量評語', rhythm: '節奏評語', themes: '主題評語',
  },
  ja: {
    title: 'AIのコメントを追加', intro: '任意の機能です。ローカルの年鑑は完成しています。', provider: 'APIプロバイダー', model: 'モデルID',
    modelHelp: 'APIアカウントで利用できるテキストモデルを入力してください。モデル一覧の取得や接続テストは行いません。', base: 'HTTPS APIのベースURL',
    baseHelp: '例：https://api.example.com/v1。/chat/completionsを追加します。ブラウザーからのリクエストに対応したAPIが必要です。', key: '自分のAPIキー',
    workspace: 'AnthropicワークスペースID（必要な場合）', save: 'この端末にキーを保存', forget: 'キーを削除', saved: 'この端末にキーを保存しました。', tabOnly: 'キーを保存できませんでした。このタブでのみ保持します。',
    forgotten: 'このブラウザーからキーを削除しました。プロバイダー側での失効や送信済みリクエストの取り消しは行われません。', forgetFailed: '使用中のキーは消去しましたが、ブラウザーが保存済みコピーの削除を拒否しました。ブラウザー設定でサイトデータを消去してください。',
    storage: '保存したキーは、master-626.github.ioの他のプロジェクトなど同じオリジンのスクリプトから読み取れます。localStorageは暗号化された保管庫ではありません。',
    titles: '任意の会話タイトル', titlesHelp: '初期状態では選択しません。実際の会話タイトルを最大三つ選べます。自動検査は個人情報を見逃すことがあります。送信してよいものだけ選んでください。',
    noTitles: '利用できるタイトルはありません。統計だけで利用できます。', selected: '{n}件のタイトルを選択', payload: '送信する正確な内容', request: '完全なリクエスト（キー非表示）', destination: '送信先：{host}',
    privacy: '本文、ファイル、自由なキーワード、日付、アカウント情報は送りません。キーは選択したAPIの認証にのみ送信します。', charges: 'プロバイダーの料金とデータ保持方針が適用されます。送信先はIPアドレスなどの通常の通信情報も受信します。',
    router: 'OpenRouterと接続先のモデルプロバイダーの両方がリクエストを処理する場合があります。', generate: 'コメントを生成', generating: 'コメントを生成中…', cancel: 'リクエストを中止', close: '閉じる',
    preview: 'AIコメントを確認', apply: 'このコメントを使う', aggregate: 'AI作成 · 集計のみ', withTitles: 'AI作成 · 集計と確認済みタイトル{n}件',
    interpretation: '利用傾向の解釈であり、性格診断ではありません。', fill: 'モデルとキーを入力すると完全なリクエストを確認できます。「コメントを生成」を押すまで送信しません。', volume: '量へのコメント', rhythm: 'リズムへのコメント', themes: 'テーマへのコメント',
  },
  es: {
    title: 'Añadir una nota escrita por IA', intro: 'Opcional. Tu anuario local ya está completo.', provider: 'Proveedor de API', model: 'ID del modelo',
    modelHelp: 'Indica un modelo de texto disponible en tu cuenta de API. No se consulta una lista de modelos ni se prueba la conexión.', base: 'URL base HTTPS de la API',
    baseHelp: 'Por ejemplo, https://api.example.com/v1. Añadimos /chat/completions. La API debe admitir solicitudes del navegador.', key: 'Tu clave de API',
    workspace: 'ID del espacio de Anthropic (si se necesita)', save: 'Guardar clave en este dispositivo', forget: 'Olvidar clave', saved: 'Clave guardada en este dispositivo.',
    tabOnly: 'El navegador no pudo guardar la clave. Solo permanece en esta pestaña.', forgotten: 'Clave eliminada de este navegador. Esto no la revoca con el proveedor ni retira las solicitudes ya enviadas.',
    forgetFailed: 'Se borró la clave activa, pero el navegador bloqueó la eliminación de la copia guardada. Borra los datos del sitio en los ajustes del navegador.',
    storage: 'Los scripts del mismo origen, incluidos otros proyectos en master-626.github.io, pueden leer una clave guardada. localStorage no es una caja fuerte cifrada.',
    titles: 'Títulos de conversación opcionales', titlesHelp: 'Ninguno se selecciona por defecto. Elige hasta tres títulos reales. El filtro automático puede omitir datos personales; selecciona solo lo que quieras enviar.',
    noTitles: 'No hay títulos aptos. Basta con las estadísticas.', selected: '{n} títulos seleccionados', payload: 'El contenido exacto que se enviará', request: 'Solicitud completa (clave oculta)', destination: 'Destino: {host}',
    privacy: 'Se excluyen mensajes completos, archivos, palabras clave libres, fechas y datos de cuenta. La clave solo se envía al servidor de API elegido para autenticarte.',
    charges: 'Se aplican las tarifas y políticas de retención del proveedor. El servidor también recibe metadatos de red normales, como tu dirección IP.', router: 'OpenRouter y el proveedor al que dirija la solicitud pueden procesarla.',
    generate: 'Generar nota', generating: 'Generando nota…', cancel: 'Cancelar solicitud', close: 'Cerrar', preview: 'Revisar la nota de IA', apply: 'Usar esta nota',
    aggregate: 'Escrito por IA · solo estadísticas', withTitles: 'Escrito por IA · estadísticas y {n} títulos revisados', interpretation: 'Una interpretación, no una evaluación de personalidad.',
    fill: 'Introduce un modelo y una clave para preparar la solicitud completa. No se envía nada hasta que elijas Generar nota.', volume: 'Comentario de volumen', rhythm: 'Comentario de ritmo', themes: 'Comentario de temas',
  },
};

export function aiText(locale: Locale, key: keyof Labels, values: Record<string, string | number> = {}): string {
  return dictionaries[locale][key].replace(/\{(\w+)\}/gu, (match, name: string) => String(values[name] ?? match));
}

const errors: Record<Locale, Record<AiErrorCode, string>> = {
  en: {
    invalid_config: 'Check the model, key, and any workspace ID.', invalid_endpoint: 'Use a valid HTTPS API base URL without credentials, a query, or a fragment.',
    invalid_payload: 'This summary cannot be sent. Your local yearbook is unchanged.', unsafe_title: 'A selected title could not pass the local privacy checks.', request_too_large: 'The reviewed request is too large. Remove selected titles.',
    response_too_large: 'The provider returned more data than this feature permits.', invalid_response: 'The model returned a note we could not safely use. Your local note is unchanged.',
    credentials: 'The provider rejected this key or its permissions. Check the key and model access.', browser_restricted: 'This account does not allow browser requests. Your local yearbook is still ready.',
    workspace_required: 'This key requires an Anthropic workspace ID.', model_not_found: 'The selected model or endpoint was not found.', rate_limit: 'The provider’s usage or rate limit was reached.',
    provider_error: 'The provider could not complete the request.', network: 'The browser could not complete this request. Check your connection, endpoint, and browser/CORS support.',
    timeout: 'The request timed out. A request already received may still be processed or billed.', cancelled: 'Request stopped in this browser. A request already received may still be processed or billed.',
  },
  'zh-Hans': {
    invalid_config: '请检查模型、密钥和工作区 ID。', invalid_endpoint: '请输入有效的 HTTPS API 基础地址，不要包含凭据、查询参数或片段。', invalid_payload: '无法发送此统计摘要。本地年鉴保持不变。',
    unsafe_title: '某个已选标题未通过本地隐私检查。', request_too_large: '请求过大，请减少选择的标题。', response_too_large: '服务商返回的数据超出此功能的限制。', invalid_response: '模型返回的评语无法安全使用，已保留本地评语。',
    credentials: '服务商拒绝了此密钥或权限，请检查密钥及模型访问权限。', browser_restricted: '此账户不允许浏览器请求。本地年鉴仍可使用。', workspace_required: '此密钥需要 Anthropic 工作区 ID。',
    model_not_found: '未找到所选模型或接口。', rate_limit: '已达到服务商的用量或速率限制。', provider_error: '服务商未能完成请求。', network: '浏览器无法完成请求，请检查网络、接口地址及浏览器/CORS 支持。',
    timeout: '请求超时。服务商仍可能处理已收到的请求并计费。', cancelled: '已在浏览器中停止请求。服务商仍可能处理已收到的请求并计费。',
  },
  'zh-Hant': {
    invalid_config: '請檢查模型、金鑰與工作區 ID。', invalid_endpoint: '請輸入有效的 HTTPS API 基礎網址，不要包含憑證、查詢參數或片段。', invalid_payload: '無法傳送此統計摘要。本機年鑑保持不變。',
    unsafe_title: '某個已選標題未通過本機隱私檢查。', request_too_large: '請求過大，請減少選取的標題。', response_too_large: '服務商傳回的資料超出此功能的限制。', invalid_response: '模型傳回的評語無法安全使用，已保留本機評語。',
    credentials: '服務商拒絕此金鑰或權限，請檢查金鑰與模型存取權限。', browser_restricted: '此帳戶不允許瀏覽器請求。本機年鑑仍可使用。', workspace_required: '此金鑰需要 Anthropic 工作區 ID。',
    model_not_found: '找不到所選模型或端點。', rate_limit: '已達到服務商的用量或速率限制。', provider_error: '服務商未能完成請求。', network: '瀏覽器無法完成請求，請檢查網路、端點與瀏覽器/CORS 支援。',
    timeout: '請求逾時。服務商仍可能處理已收到的請求並計費。', cancelled: '已在瀏覽器中停止請求。服務商仍可能處理已收到的請求並計費。',
  },
  ja: {
    invalid_config: 'モデル、キー、ワークスペースIDを確認してください。', invalid_endpoint: '認証情報、クエリ、フラグメントを含まない有効なHTTPSベースURLを入力してください。', invalid_payload: 'この集計は送信できません。ローカルの年鑑は変更されません。',
    unsafe_title: '選択したタイトルがプライバシー検査を通過しませんでした。', request_too_large: 'リクエストが大きすぎます。選択したタイトルを減らしてください。', response_too_large: '応答がこの機能の上限を超えています。', invalid_response: '応答を安全に利用できませんでした。ローカルのコメントを保持します。',
    credentials: 'キーまたは権限が拒否されました。キーとモデルの利用権限を確認してください。', browser_restricted: 'このアカウントはブラウザーからのリクエストを許可していません。ローカルの年鑑は利用できます。', workspace_required: 'このキーにはAnthropicワークスペースIDが必要です。',
    model_not_found: 'モデルまたはエンドポイントが見つかりません。', rate_limit: 'プロバイダーの使用量またはレートの上限に達しました。', provider_error: 'プロバイダーがリクエストを完了できませんでした。', network: '通信を完了できません。接続、URL、ブラウザー/CORS対応を確認してください。',
    timeout: 'タイムアウトしました。送信済みのリクエストは処理や課金が続く場合があります。', cancelled: 'このブラウザーで中止しました。送信済みのリクエストは処理や課金が続く場合があります。',
  },
  es: {
    invalid_config: 'Comprueba el modelo, la clave y el ID del espacio.', invalid_endpoint: 'Usa una URL base HTTPS válida, sin credenciales, parámetros ni fragmentos.', invalid_payload: 'No se puede enviar este resumen. El anuario local no cambia.',
    unsafe_title: 'Un título seleccionado no superó los controles locales de privacidad.', request_too_large: 'La solicitud es demasiado grande. Elimina títulos seleccionados.', response_too_large: 'La respuesta supera el límite de esta función.', invalid_response: 'La nota no se puede usar de forma segura. Se conserva la nota local.',
    credentials: 'El proveedor rechazó la clave o sus permisos. Comprueba la clave y el acceso al modelo.', browser_restricted: 'Esta cuenta no permite solicitudes del navegador. El anuario local sigue disponible.', workspace_required: 'Esta clave requiere un ID de espacio de Anthropic.',
    model_not_found: 'No se encontró el modelo o el endpoint.', rate_limit: 'Se alcanzó el límite de uso o de solicitudes del proveedor.', provider_error: 'El proveedor no pudo completar la solicitud.', network: 'El navegador no pudo completar la solicitud. Comprueba la conexión, el endpoint y su compatibilidad con CORS.',
    timeout: 'La solicitud agotó el tiempo. Lo ya recibido puede seguir procesándose o facturándose.', cancelled: 'Solicitud detenida en este navegador. Lo ya recibido puede seguir procesándose o facturándose.',
  },
};

export function aiErrorText(locale: Locale, code: AiErrorCode): string { return errors[locale][code]; }
