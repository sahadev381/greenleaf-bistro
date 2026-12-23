import { sql } from 'drizzle-orm';
import type { DbClient } from './db';

/**
 * Atomically allocates the next document number for a branch / fiscal year / kind.
 * Must run inside the same transaction that inserts the document, so a rolled-back
 * write never burns a number and two terminals can never receive the same one.
 */
export async function allocateSequence(
  tx: DbClient,
  branchId: string,
  fiscalYear: string,
  kind: string
): Promise<number> {
  const result = await tx.execute(sql`
    INSERT INTO sequences (branch_id, fiscal_year, kind, next_seq)
    VALUES (${branchId}, ${fiscalYear}, ${kind}, 2)
    ON CONFLICT (branch_id, fiscal_year, kind)
    DO UPDATE SET next_seq = sequences.next_seq + 1
    RETURNING next_seq - 1 AS seq
  `);
  const row = result.rows[0] as { seq: number | string } | undefined;
  if (!row) throw new Error('Sequence allocation failed');
  return Number(row.seq);
}
