import * as openai from './embeddings.mjs'
import * as ollama from './ollama.mjs'

export function selectProvider(name = 'ollama') {
  switch (name) {
    case 'ollama':
      return {
        name,
        ...ollama,
        questionsIndex: 'rehearse_questions_bge_m3_v1',
        skillsIndex: 'rehearse_skills_bge_m3_v1',
      }
    case 'openai':
      // Retain the original collections and fingerprints when switching back.
      return {
        name,
        ...openai,
        questionsIndex: 'rehearse_questions_v1',
        skillsIndex: 'rehearse_skills_v1',
      }
    default:
      throw Error('Invalid EMBEDDING_PROVIDER. Choose ollama or openai.')
  }
}

export const provider = selectProvider(process.env.EMBEDDING_PROVIDER)
export const validVector = (vector) => openai.validVector(vector, provider.dimensions)
