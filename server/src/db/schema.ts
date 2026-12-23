import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** Staff roles enforced server-side. */
export type StaffRole = 'admin' | 'manager' | 'cashier' | 'kitchen' | 'front_desk';

export const branches = pgTable('branches', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const staff = pgTable('staff', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role').$type<StaffRole>().notNull(),
  active: boolean('active').notNull().default(true),
  passwordSalt: text('password_salt').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  staffId: uuid('staff_id')
    .notNull()
    .references(() => staff.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Gapless document number allocators, keyed per branch / fiscal year / kind.
 * Rows are only ever advanced inside the same transaction that inserts the document.
 */
export const sequences = pgTable(
  'sequences',
  {
    branchId: text('branch_id').notNull(),
    fiscalYear: text('fiscal_year').notNull(),
    kind: text('kind').notNull(),
    nextSeq: integer('next_seq').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.branchId, t.fiscalYear, t.kind] })]
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    branchId: text('branch_id').notNull(),
    fiscalYear: text('fiscal_year').notNull(),
    orderNumber: integer('order_number').notNull(),
    status: text('status').notNull().default('new'),
    source: text('source').notNull().default('pos'),
    fulfillment: text('fulfillment').notNull().default('dine_in'),
    tableNumber: integer('table_number'),
    customerName: text('customer_name'),
    customerPhone: text('customer_phone'),
    notes: text('notes'),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 12, scale: 2 }).notNull().default('0'),
    tax: numeric('tax', { precision: 12, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 12, scale: 2 }).notNull().default('0'),
    paymentStatus: text('payment_status').notNull().default('unpaid'),
    createdBy: uuid('created_by').references(() => staff.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('orders_branch_fy_number_uq').on(t.branchId, t.fiscalYear, t.orderNumber),
    index('orders_created_at_idx').on(t.createdAt),
  ]
);

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: text('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  menuId: text('menu_id'),
  name: text('name').notNull(),
  qty: integer('qty').notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
  lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
});

export const invoices = pgTable(
  'invoices',
  {
    id: text('id').primaryKey(),
    fiscalInvoiceNo: text('fiscal_invoice_no').notNull().unique(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    branchId: text('branch_id').notNull(),
    fiscalYear: text('fiscal_year').notNull(),
    seq: integer('seq').notNull(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discount: numeric('discount', { precision: 12, scale: 2 }).notNull().default('0'),
    tax: numeric('tax', { precision: 12, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 12, scale: 2 }).notNull(),
    locked: boolean('locked').notNull().default(true),
    issuedBy: uuid('issued_by').references(() => staff.id),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    /** Idempotency key from the client op, so retries never duplicate an invoice. */
    clientOpId: text('client_op_id').unique(),
  },
  (t) => [uniqueIndex('invoices_branch_fy_seq_uq').on(t.branchId, t.fiscalYear, t.seq)]
);

export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .notNull()
    .references(() => orders.id),
  invoiceId: text('invoice_id').references(() => invoices.id),
  method: text('method').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  reference: text('reference'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const auditEvents = pgTable(
  'audit_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: uuid('actor_id'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    before: jsonb('before'),
    after: jsonb('after'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_created_at_idx').on(t.createdAt)]
);
