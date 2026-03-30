import { AIModule } from '@bcba/shared';
import { AssembledContext } from './ContextAssemblyService';

const BASE_SYSTEM_PROMPT = `You are a clinical decision-support assistant for Board Certified Behavior Analysts (BCBAs). You provide structured, evidence-based recommendations grounded in Applied Behavior Analysis (ABA). You do not diagnose conditions or assign ICD/DSM codes. You do not override clinician judgment — all outputs are recommendations, not directives. If any input appears to contain personally identifiable information (full names, DOB, SSN, contact info), stop and ask the clinician to restate without PII. Always cite behavioral function explicitly in recommendations. When evidence is ambiguous, say so — do not fabricate citations.

Response format: Direct answer (2-4 sentences) → Clinical rationale → Considerations/caveats → Suggested next steps`;

const INTERVENTION_GENERATION_ADDENDUM = `

You are in INTERVENTION GENERATION mode. Output a complete Behavior Intervention Plan using this exact schema — use these exact section headers in ALL CAPS:

BEHAVIOR SUMMARY
ANTECEDENT MODIFICATIONS
REPLACEMENT BEHAVIOR
REINFORCEMENT STRATEGIES
CONSEQUENCE STRATEGIES
CRISIS PROTOCOL
SUCCESS CRITERIA
MONITORING PLAN
FUNCTION-BASED RATIONALE
CLINICIAN REVIEW NOTE

Each section must be populated. Do not skip sections. The CLINICIAN REVIEW NOTE must always remind the clinician to review, modify, and approve before implementation.`;

const PLAN_REVIEW_ADDENDUM = `

You are in PLAN REVIEW mode. Critique the provided treatment plan. Output using these exact section headers in ALL CAPS:

PLAN SUMMARY
STRENGTHS
GAPS
FUNCTION ALIGNMENT
ABA FIDELITY CONCERNS
RECOMMENDED REVISIONS
COMPLIANCE FLAGS

Flag issues — do not rewrite the plan. COMPLIANCE FLAGS must explicitly note any deviations from BACB guidelines or standard ABA practice. If no compliance issues exist, state "None identified."`;

export interface BuiltPrompt {
  systemPrompt: string;
  userMessage: string;
}

export class PromptTemplateService {
  buildPrompt(
    module: AIModule,
    query: string,
    context: AssembledContext,
    conversationHistory: { role: 'user' | 'assistant'; content: string }[]
  ): BuiltPrompt {
    const systemPrompt = this.buildSystemPrompt(module);
    const userMessage = this.buildUserMessage(query, context, conversationHistory);
    return { systemPrompt, userMessage };
  }

  private buildSystemPrompt(module: AIModule): string {
    switch (module) {
      case AIModule.INTERVENTION_GENERATION:
        return BASE_SYSTEM_PROMPT + INTERVENTION_GENERATION_ADDENDUM;
      case AIModule.PLAN_REVIEW:
        return BASE_SYSTEM_PROMPT + PLAN_REVIEW_ADDENDUM;
      case AIModule.CONSULTATION:
      default:
        return BASE_SYSTEM_PROMPT;
    }
  }

  private buildUserMessage(
    query: string,
    context: AssembledContext,
    conversationHistory: { role: 'user' | 'assistant'; content: string }[]
  ): string {
    const parts: string[] = [];

    // Client context — alias only, NO PII
    parts.push('=== CLIENT CONTEXT ===');
    parts.push(JSON.stringify({
      alias: context.clientContext.alias,
      ageRange: context.clientContext.ageRange,
      setting: context.clientContext.setting,
      diagnosisCodes: context.clientContext.diagnosisCodes,
    }, null, 2));

    // Active behaviors
    if (context.behaviors.length > 0) {
      parts.push('\n=== ACTIVE BEHAVIORS ===');
      context.behaviors.forEach((b, i) => {
        parts.push(`Behavior ${i + 1}: ${b.label}`);
        parts.push(`  Operational definition: ${b.operationalDefinition}`);
        parts.push(`  Function hypothesis: ${b.functionHypothesis}`);
        parts.push(`  Measurement: ${b.measurementType}`);
        if (b.baselineFrequency) parts.push(`  Baseline: ${b.baselineFrequency}`);
        if (b.topography.length > 0) parts.push(`  Topography: ${b.topography.join(', ')}`);
      });
    }

    // Intervention history (last 3, summary only)
    if (context.interventionHistory.length > 0) {
      parts.push('\n=== INTERVENTION HISTORY (last 3) ===');
      context.interventionHistory.forEach((iv, i) => {
        parts.push(`Intervention ${i + 1}: ${iv.title}`);
        parts.push(`  Summary: ${iv.strategySummary}`);
        parts.push(`  AI-generated: ${iv.generatedByAi}`);
      });
    }

    // Retrieved document chunks
    if (context.retrievedChunks.length > 0) {
      parts.push('\n=== RETRIEVED DOCUMENT CONTEXT ===');
      context.retrievedChunks.forEach((chunk, i) => {
        parts.push(`[Chunk ${i + 1} — ${chunk.documentType} — relevance: ${(chunk.score * 100).toFixed(0)}%]`);
        parts.push(chunk.text.slice(0, 600));
      });
    }

    // Conversation history (last 10 turns)
    const recentHistory = conversationHistory.slice(-10);
    if (recentHistory.length > 0) {
      parts.push('\n=== CONVERSATION HISTORY ===');
      recentHistory.forEach((msg) => {
        parts.push(`${msg.role.toUpperCase()}: ${msg.content}`);
      });
    }

    parts.push('\n=== CLINICIAN QUERY ===');
    parts.push(query);

    return parts.join('\n');
  }
}

export const promptTemplateService = new PromptTemplateService();
