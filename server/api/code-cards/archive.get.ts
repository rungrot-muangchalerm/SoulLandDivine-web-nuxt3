import type { RowDataPacket } from 'mysql2'
import { cardAdmin } from '../../utils/code-cards'
import { getGameDatabase } from '../../utils/database'
import { ARCHIVE_PAGE_SIZE, normalizeArchivePage } from '../../../utils/code-card-archive'

export default defineEventHandler(async event => {
  await cardAdmin(event)
  const page = normalizeArchivePage(getQuery(event).page)
  const database = getGameDatabase()
  const [counts] = await database.query<RowDataPacket[]>('SELECT COUNT(*) AS total FROM character_card_codes')
  const total = Number(counts[0]?.total ?? 0)
  const [rows] = await database.execute<RowDataPacket[]>(
    "SELECT c.id,c.code_text,c.status,c.snapshot_json,CASE WHEN c.status='used' THEN t.definition_json END AS preview_json,c.redeemed_uid,c.redeemed_at FROM character_card_codes c JOIN character_card_batches b ON b.id=c.batch_id LEFT JOIN character_card_templates t ON t.id=b.template_id ORDER BY CASE WHEN c.code_text LIKE 'CVE-%' THEN 0 ELSE 1 END ASC, CASE WHEN c.status = 'used' THEN 1 ELSE 0 END ASC, b.created_at DESC, c.id DESC LIMIT ? OFFSET ?",
    [ARCHIVE_PAGE_SIZE, (page - 1) * ARCHIVE_PAGE_SIZE],
  )
  return {
    page,
    total,
    cards: rows.map(x => ({
      id: String(x.id),
      code: x.code_text ?? '',
      status: x.status,
      definition: JSON.parse(x.snapshot_json),
      previewDefinition: JSON.parse(x.preview_json ?? x.snapshot_json),
      redeemedUid: x.redeemed_uid,
      redeemedAt: x.redeemed_at,
    })),
  }
})