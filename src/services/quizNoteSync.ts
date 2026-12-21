import { getCustomizedCatalog } from './catalogStore';
import { loadQuizConfig, saveQuizConfig } from './quizConfigStore';
import {
  syncQuizNotesWithCatalog,
  QuizNotesSyncResult
} from '../utils/quizNoteAssignment';

/**
 * Coloca en el Test Inteligente todas las notas del catálogo que aún no
 * pertenecen a ningún acorde y guarda el resultado en Supabase.
 *
 * Se ejecuta cuando el administrador agrega o edita una nota. Para visitantes
 * el test también aplica la misma asignación en memoria, así que una nota
 * nueva aparece de inmediato aunque todavía no se haya guardado.
 */
export async function syncQuizNotesWithCatalogAndSave(): Promise<QuizNotesSyncResult> {
  const config = await loadQuizConfig();
  const result = syncQuizNotesWithCatalog(config, getCustomizedCatalog());

  if (result.added.length > 0) {
    await saveQuizConfig(result.config);
  }

  return result;
}
