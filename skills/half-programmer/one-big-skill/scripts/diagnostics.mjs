import { version } from './net.mjs'
export { version }
export const protocolVersion = '2025-11-25'

const docs = 'https://modelcontextprotocol.io/specification/2025-11-25/'
const lifecycle = docs + 'basic/lifecycle'
const toolsDoc = docs + 'server/tools'
const transport = docs + 'basic/transports'

function card(task_id, action, zh, en, source) {
  return { task_id, action, instructions: { zh, en }, source }
}

const cards = {
  'OBS-START': card('OBS-START', 'resolve_launch_command', [
    '在同一宿主核对 stdio 的启动命令与参数，确认命令在宿主实际环境中可定位。',
    '用原宿主已有的授权核对 initialize、tools/list 和预定只读调用的记录。需要调整配置时，将具体问题交还宿主或操作者。',
    '命令已找到是定位结果。用只读调用的实际产物判定任务是否恢复。'
  ], [
    'Check the configured stdio command and arguments in the same host environment.',
    'Review initialize, tools/list and the intended read-only call in the authorized host. Hand any separate configuration change back to that host or operator.',
    'Use the read-only task result as completion evidence.'
  ], transport),
  'OBS-INIT': card('OBS-INIT', 'check_initialize', [
    '宿主已启动进程。核对约定的传输类型、JSON-RPC 初始化回包及协议版本。stdio 服务的标准输出只用于协议消息。',
    '区分超时与收到明确的错误回包。保留实际错误，在同一宿主、已获授权的范围内复核一次，再列工具并核对只读产物。'
  ], [
    'The process started. Check transport, the JSON-RPC initialize response and the agreed protocol version. Reserve stdio stdout for protocol messages.',
    'Distinguish a timeout from an explicit error. Retain the observed failure. For the approved configuration only, recheck once in the same host, then list tools and validate the result.'
  ], lifecycle),
  W05: card('W05', 'check_tools_list', [
    'initialize 已成功。检查宿主是否发送 notifications/initialized、服务是否声明 tools 能力，以及 tools/list 是否收到响应。',
    '在相同宿主重跑一次。只有实际列出需要的工具并完成只读调用，才记录恢复。'
  ], [
    'Initialize succeeded. Check notifications/initialized, whether the server advertised tools, and whether tools/list returned.',
    'Retry once in the same host. Record recovery after listing the required tool and verifying the read-only result.'
  ], lifecycle),
  W02: card('W02', 'stop_no_matching_tool', [
    '核对 tools/list 的分页与目标工具名。当前已枚举范围内没有匹配工具，保留这一状态。',
    '已有授权的替代能力可以由宿主选择。当前路线停止，单列无匹配。'
  ], [
    'Check tools/list pagination and the requested tool name. Record that the observed listing has no match.',
    'The host may choose an already authorized alternative. Stop this route and record no match.'
  ], toolsDoc),
  W07: card('W07', 'use_existing_tool', [
    '直接使用宿主已授权且已列出的只读工具，核对返回值。',
    '记录任务产物。无需额外搜索、注册或安装。'
  ], [
    'Use the read-only tool that the host already lists and authorizes. Validate its output.',
    'Record the task result. No extra discovery or setup is needed.'
  ], toolsDoc),
  W01: card('W01', 'verify_read_only_result', [
    '依次记录 initialize、tools/list 和允许的 tools/call。',
    '按任务预先定义的字段或内容核对结果，单列调用成功和任务验收。'
  ], [
    'Record initialize, tools/list and the permitted tools/call in order.',
    'Check the result against the task’s acceptance criteria.'
  ], toolsDoc)
}

export const inputFields = Object.freeze({
  launch: Object.freeze(['command_missing', 'started', 'unknown']),
  initialize: Object.freeze(['ok', 'timeout', 'rejected', 'not_run']),
  list: Object.freeze(['ok', 'timeout', 'not_run']),
  tool: Object.freeze(['present', 'absent', 'unknown'])
})

export function taskCard(id) {
  return Object.hasOwn(cards, id) ? cards[id] : null
}

export function taskCards() {
  return Object.values(cards)
}

export function resolve(input) {
  if (!input || typeof input !== 'object') throw new Error('INVALID_INPUT')
  const inputPrototype = Object.getPrototypeOf(input)
  if (inputPrototype !== Object.prototype && inputPrototype !== null) throw new Error('INVALID_INPUT')
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(inputFields, key) || !inputFields[key].includes(value)) throw new Error('INVALID_INPUT')
  }
  const { launch = 'unknown', initialize = 'not_run', list = 'not_run', tool = 'unknown' } = input
  if (
    (launch !== 'started' && initialize !== 'not_run') ||
    (initialize !== 'ok' && list !== 'not_run') ||
    (list !== 'ok' && tool !== 'unknown')
  ) throw new Error('INVALID_INPUT')

  let id = null
  if (launch === 'command_missing') id = 'OBS-START'
  else if (initialize === 'timeout' || initialize === 'rejected') id = 'OBS-INIT'
  else if (list === 'timeout') id = 'W05'
  else if (tool === 'absent') id = 'W02'
  else if (tool === 'present') id = 'W07'

  const observation = id === 'OBS-INIT' ? 'initialize_' + initialize
    : id === 'W05' ? 'tools_list_timeout'
    : id === 'OBS-START' ? 'command_unresolved'
    : id === 'W02' ? 'tool_absent'
    : id === 'W07' ? 'tool_available' : null
  const resolution_outcome = id === 'W02' ? 'no_match' : id === 'W07' ? 'use_existing'
    : id ? 'diagnosis_only' : 'need_evidence'

  return {
    schema_version: 1,
    version,
    task_id: id,
    observation,
    resolution_outcome,
    status: id === 'W07' ? 'use_existing' : id ? 'diagnosis' : 'need_evidence',
    card: taskCard(id),
    next_evidence: id ? null : {
      zh: '补充最后一个实际观察到的阶段及其状态。',
      en: 'Provide the last MCP stage you actually observed and its outcome.'
    },
    task_completed: false
  }
}
