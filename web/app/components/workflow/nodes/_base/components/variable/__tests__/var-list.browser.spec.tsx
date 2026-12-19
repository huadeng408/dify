import type { AgentV2NodeType } from '@/app/components/workflow/nodes/agent-v2/types'
import type { LLMNodeType } from '@/app/components/workflow/nodes/llm/types'
import type { ToolNodeType } from '@/app/components/workflow/nodes/tool/types'
import type { Variable } from '@/app/components/workflow/types'
import { useState } from 'react'
import ReactFlow from 'reactflow'
import { page, userEvent } from 'vite-plus/test/browser'
import { CollectionType } from '@/app/components/tools/types'
import { createEdge, createNode } from '@/app/components/workflow/__tests__/fixtures'
import { renderWorkflowBrowserComponent } from '@/app/components/workflow/__tests__/workflow-browser-test-env'
import { VarKindType } from '@/app/components/workflow/nodes/_base/types'
import { Type } from '@/app/components/workflow/nodes/llm/types'
import { BlockEnum, VarType } from '@/app/components/workflow/types'
import { consoleQuery } from '@/service/console'
import { createConsoleQueryWrapper } from '@/test/console/query-data'
import { createToolProviderFixture } from '@/test/console/tool-provider-fixture'
import { seedToolProviders } from '@/test/console/tool-providers'
import VarList from '../var-list'
import VarReferencePicker from '../var-reference-picker'

function EndOutputsHarness({ initial }: { initial: Variable[] }) {
  const [variables, setVariables] = useState(initial)
  return (
    <div style={{ padding: 24, width: 420 }}>
      <VarList nodeId="end-node" readonly={false} list={variables} onChange={setVariables} />
      <output aria-label="Saved variables">{JSON.stringify(variables)}</output>
    </div>
  )
}

it('persists child field value_type for LLM structured_output sub-fields in Chromium', async () => {
  await page.viewport(1280, 800)

  const llmData: LLMNodeType = {
    title: 'LLM',
    desc: '',
    type: BlockEnum.LLM,
    model: {
      provider: 'openai',
      name: 'gpt-4o',
      mode: 'chat',
      completion_params: {},
    },
    prompt_template: [],
    context: { enabled: false, variable_selector: [] },
    vision: { enabled: false },
    structured_output_enabled: true,
    structured_output: {
      schema: {
        type: Type.object,
        additionalProperties: false,
        properties: {
          summary: { type: Type.string },
          keywords: { type: Type.array, items: { type: Type.string } },
          meta: {
            type: Type.object,
            properties: {
              score: { type: Type.number },
            },
          },
        },
      },
    },
  }

  const nodes = [
    createNode({ id: 'llm-node', data: llmData }),
    createNode({ id: 'end-node', data: { title: 'End', desc: '', type: BlockEnum.End } }),
  ]
  const edges = [
    createEdge({
      source: 'llm-node',
      target: 'end-node',
      data: { sourceType: BlockEnum.LLM, targetType: BlockEnum.End },
    }),
  ]

  const screen = await renderWorkflowBrowserComponent(
    <div style={{ display: 'flex', width: 1200, height: 700 }}>
      <div style={{ width: 600, height: 600 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          edgesFocusable={false}
          nodesFocusable={false}
          proOptions={{ hideAttribution: true }}
        />
      </div>
      <EndOutputsHarness
        initial={[
          { variable: '', value_selector: [] },
          { variable: '', value_selector: [] },
          { variable: '', value_selector: [] },
        ]}
      />
    </div>,
    { initialStoreState: { isWorkflowDataLoaded: true } },
  )

  const pickStructuredField = async (fieldName: string) => {
    const trigger = screen
      .getByRole('button', { name: /workflow\.common\.setVarValuePlaceholder/ })
      .first()
    await trigger.click()
    await userEvent.hover(screen.getByText('structured_output'))
    await screen.getByText(fieldName).click()
  }

  await pickStructuredField('summary')
  await pickStructuredField('keywords')
  await pickStructuredField('score')

  const saved = screen.getByRole('status', { name: 'Saved variables' })
  await expect.element(saved).toHaveTextContent(
    JSON.stringify([
      {
        variable: 'summary',
        value_selector: ['llm-node', 'structured_output', 'summary'],
        value_type: VarType.string,
      },
      {
        variable: 'keywords',
        value_selector: ['llm-node', 'structured_output', 'keywords'],
        value_type: VarType.arrayString,
      },
      {
        variable: 'score',
        value_selector: ['llm-node', 'structured_output', 'meta', 'score'],
        value_type: VarType.number,
      },
    ]),
  )
})

it('keeps bare tool object outputs typed as object instead of matching file schema', async () => {
  await page.viewport(1280, 800)

  const { queryClient } = createConsoleQueryWrapper({ appDslVersion: '0.6.0' })
  const toolProvider = createToolProviderFixture({
    id: 'wf-tool-provider',
    name: 'wf_tool',
    type: CollectionType.workflow,
    tools: [
      {
        name: 'sub_workflow',
        author: 'Dify',
        label: { en_US: 'Sub Workflow' },
        description: { en_US: 'Workflow tool' },
        parameters: [],
        output_schema: {
          type: 'object',
          properties: {
            raw_payload: { type: 'object', description: '' },
            summary: { type: 'string', description: '' },
          },
        },
      },
    ],
  })

  const toolData: ToolNodeType = {
    title: 'Sub Workflow',
    desc: '',
    type: BlockEnum.Tool,
    provider_id: 'wf-tool-provider',
    provider_type: CollectionType.workflow,
    provider_name: 'wf_tool',
    tool_name: 'sub_workflow',
    tool_label: 'Sub Workflow',
    tool_parameters: {},
    tool_configurations: {},
  }

  const nodes = [
    createNode({ id: 'tool-node', data: toolData }),
    createNode({ id: 'end-node', data: { title: 'End', desc: '', type: BlockEnum.End } }),
  ]
  const edges = [
    createEdge({
      source: 'tool-node',
      target: 'end-node',
      data: { sourceType: BlockEnum.Tool, targetType: BlockEnum.End },
    }),
  ]

  const screen = await renderWorkflowBrowserComponent(
    <div style={{ display: 'flex', width: 1200, height: 700 }}>
      <div style={{ width: 600, height: 600 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          edgesFocusable={false}
          nodesFocusable={false}
          proOptions={{ hideAttribution: true }}
        />
      </div>
      <EndOutputsHarness initial={[{ variable: '', value_selector: [] }]} />
    </div>,
    {
      queryClient,
      initialStoreState: { isWorkflowDataLoaded: true },
    },
  )

  // Seed workflow tool provider & built-in file schema definition after wrapper setup
  seedToolProviders(queryClient, {
    builtInTools: [],
    customTools: [],
    workflowTools: [toolProvider],
    mcpTools: [],
  })
  queryClient.setQueryData(consoleQuery.spec.schemaDefinitions.get.queryKey(), [
    {
      name: 'file',
      label: 'File',
      schema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          filename: { type: 'string' },
        },
      },
    },
  ])

  await screen
    .getByRole('button', { name: /workflow\.common\.setVarValuePlaceholder/ })
    .first()
    .click()
  await screen.getByText('raw_payload').click()

  const saved = screen.getByRole('status', { name: 'Saved variables' })
  await expect.element(saved).toHaveTextContent(
    JSON.stringify([
      {
        variable: 'raw_payload',
        value_selector: ['tool-node', 'raw_payload'],
        value_type: VarType.object,
      },
    ]),
  )
})

it.each([
  { field: 'score', type: VarType.number, numericOnly: true, supportFile: true, picked: true },
  { field: 'constructor', type: VarType.string, supportFile: true, picked: true },
  { field: 'prototype', type: VarType.string, supportFile: true, picked: true },
  { field: 'attachment', type: VarType.file, supportFile: true, picked: true },
  { field: 'attachment', type: VarType.file, supportFile: false, picked: false },
  { field: 'flags', type: VarType.arrayBoolean, supportFile: true, picked: true },
])(
  'handles Agent v2 report.metrics.$field (selectable: $picked) with its complete selector',
  async ({ field, type, numericOnly, supportFile, picked }) => {
    await page.viewport(1280, 800)

    const agentData: AgentV2NodeType = {
      type: BlockEnum.AgentV2,
      title: 'Agent',
      desc: '',
      agent_node_kind: 'dify_agent',
      version: '2',
      agent_declared_outputs: [
        {
          name: 'report',
          type: 'object',
          children: [
            {
              name: 'metrics',
              type: 'object',
              children: [
                { name: 'score', type: 'number' },
                { name: 'constructor', type: 'string' },
                { name: 'prototype', type: 'string' },
                { name: 'attachment', type: 'file' },
                { name: 'flags', type: 'array', array_item: { type: 'boolean' } },
              ],
            },
          ],
        },
      ],
    }
    const nodes = [
      createNode({ id: 'agent-node', data: agentData }),
      createNode({ id: 'end-node', data: { title: 'End', desc: '', type: BlockEnum.End } }),
    ]
    const edges = [
      createEdge({
        source: 'agent-node',
        target: 'end-node',
        data: { sourceType: BlockEnum.AgentV2, targetType: BlockEnum.End },
      }),
    ]
    const onChange = vi.fn()
    const screen = await renderWorkflowBrowserComponent(
      <div style={{ display: 'flex', width: 1200, height: 700 }}>
        <div style={{ width: 600, height: 600 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            edgesFocusable={false}
            nodesFocusable={false}
            proOptions={{ hideAttribution: true }}
          />
        </div>
        <VarReferencePicker
          nodeId="end-node"
          readonly={false}
          value={[]}
          onChange={onChange}
          defaultVarKindType={VarKindType.variable}
          isSupportFileVar={supportFile}
          filterVar={
            numericOnly
              ? (variable, selector) =>
                  variable.type === VarType.number &&
                  selector.join('.') === 'agent-node.report.metrics.score'
              : undefined
          }
        />
      </div>,
      { initialStoreState: { isWorkflowDataLoaded: true } },
    )

    await screen.getByRole('button', { name: /workflow\.common\.setVarValuePlaceholder/ }).click()
    const reportButton = screen.getByRole('button', { name: 'report object' })
    await userEvent.hover(reportButton)
    if (numericOnly) {
      await reportButton.click()
      await screen.getByRole('button', { name: 'metrics object' }).click()
    }
    expect(onChange).not.toHaveBeenCalled()

    const fieldButton = screen.getByRole('button', { name: `${field} ${type}` })
    await expect.element(fieldButton).toBeVisible()
    expect(screen.getByText('prototype', { exact: true }).all()).toHaveLength(numericOnly ? 0 : 1)
    await fieldButton.click()

    const changes = picked
      ? [
          [
            ['agent-node', 'report', 'metrics', field],
            VarKindType.variable,
            { variable: field, type },
          ],
        ]
      : []
    expect(onChange.mock.calls).toEqual(changes)
  },
)
