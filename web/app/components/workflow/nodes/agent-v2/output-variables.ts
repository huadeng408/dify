import type {
  DeclaredOutputConfig,
  WorkflowOutputRoutes,
} from '@dify/contracts/api/console/apps/types.gen'
import type {
  DeclaredOutputChildConfig,
  EditableOutputConfig,
} from './components/agent-output-variables/utils'
import type { AgentV2NodeType } from './types'
import type { Var } from '@/app/components/workflow/types'
import { VarType } from '@/app/components/workflow/types'
import { getOutputChildren } from './components/agent-output-variables/utils'

export const agentV2SystemTextOutput: DeclaredOutputConfig = Object.freeze({
  name: 'text',
  type: 'string',
  required: false,
  description: 'Free-form text answer.',
})

export const AGENT_V2_RESERVED_OUTPUT_NAMES: ReadonlySet<string> = new Set([
  'text',
  'switch',
  '_session',
])

const outputVarTypes: Record<DeclaredOutputConfig['type'], VarType> = {
  array: VarType.array,
  boolean: VarType.boolean,
  file: VarType.file,
  number: VarType.number,
  object: VarType.object,
  string: VarType.string,
}

const arrayItemVarTypes: Record<DeclaredOutputConfig['type'], VarType> = {
  array: VarType.array,
  boolean: VarType.arrayBoolean,
  file: VarType.arrayFile,
  number: VarType.arrayNumber,
  object: VarType.arrayObject,
  string: VarType.arrayString,
}

export function getAgentV2DeclaredOutputs(data: AgentV2NodeType) {
  return normalizeAgentV2DeclaredOutputs(
    data.agent_declared_outputs ?? [],
    data.agent_output_routes,
  )
}

export function getAgentV2CustomDeclaredOutputs(outputs: readonly DeclaredOutputConfig[]) {
  return outputs.filter((output) => !AGENT_V2_RESERVED_OUTPUT_NAMES.has(output.name))
}

export function normalizeAgentV2DeclaredOutputs(
  outputs: readonly DeclaredOutputConfig[],
  routes?: WorkflowOutputRoutes,
) {
  const systemOutputs: DeclaredOutputConfig[] = [agentV2SystemTextOutput]
  if (routes?.enabled)
    systemOutputs.push({
      name: 'switch',
      type: 'string',
      required: true,
      description: 'Selected output route ID.',
    })
  return [...systemOutputs, ...getAgentV2CustomDeclaredOutputs(outputs)]
}

export function getDeclaredOutputVarType(
  output: Pick<EditableOutputConfig, 'type' | 'array_item'>,
) {
  if (output.type === 'array') {
    const itemType = output.array_item?.type
    return itemType && Object.hasOwn(arrayItemVarTypes, itemType)
      ? arrayItemVarTypes[itemType]
      : VarType.arrayObject
  }

  return outputVarTypes[output.type]
}

function isDeclaredOutputChild(value: unknown): value is DeclaredOutputChildConfig {
  if (!value || typeof value !== 'object') return false
  return (
    'name' in value &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    'type' in value &&
    typeof value.type === 'string' &&
    Object.hasOwn(outputVarTypes, value.type)
  )
}

function declaredOutputToVar(output: EditableOutputConfig): Var {
  const variable: Var = {
    variable: output.name,
    type: getDeclaredOutputVarType(output),
  }

  if (output.type === 'object') {
    const children = getOutputChildren(output)
    if (Array.isArray(children)) {
      const variables = children.filter(isDeclaredOutputChild).map(declaredOutputToVar)
      if (variables.length) variable.children = variables
    }
  }

  return variable
}

export function getAgentV2OutputVars(data: AgentV2NodeType): Var[] {
  return getAgentV2DeclaredOutputs(data).map(declaredOutputToVar)
}
