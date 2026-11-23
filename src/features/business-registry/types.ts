import { z } from 'zod';

const cnpjSchema = z.string().regex(/^[A-Z0-9]{12}\d{2}$/);
const nullableTextSchema = z.string().nullable();

export const businessRegistryRecordSchema = z.object({
  cnpj: cnpjSchema,
  legalName: z.string().min(1),
  tradeName: nullableTextSchema,
  registrationStatus: nullableTextSchema,
  companyType: nullableTextSchema,
  size: nullableTextSchema,
  openingDate: nullableTextSchema,
  mainActivity: z.object({
    code: nullableTextSchema,
    description: nullableTextSchema
  }).strict().nullable(),
  address: z.object({
    street: nullableTextSchema,
    number: nullableTextSchema,
    complement: nullableTextSchema,
    district: nullableTextSchema,
    city: nullableTextSchema,
    state: nullableTextSchema,
    postalCode: nullableTextSchema
  }).strict(),
  source: z.enum(['ReceitaWS', 'Manual']),
  sourceUpdatedAt: z.string().datetime()
}).strict();

export const companyProfileSaveInputSchema = z.object({
  cnpj: cnpjSchema,
  legalName: z.string().trim().min(1).max(200).optional(),
  tradeName: nullableTextSchema.optional(),
  registrationStatus: nullableTextSchema.optional(),
  companyType: nullableTextSchema.optional(),
  size: nullableTextSchema.optional(),
  openingDate: nullableTextSchema.optional(),
  mainActivityCode: nullableTextSchema.optional(),
  mainActivityDescription: nullableTextSchema.optional(),
  street: nullableTextSchema.optional(),
  number: nullableTextSchema.optional(),
  complement: nullableTextSchema.optional(),
  district: nullableTextSchema.optional(),
  city: nullableTextSchema.optional(),
  state: nullableTextSchema.optional(),
  postalCode: nullableTextSchema.optional()
}).strict();

export type BusinessRegistryRecord = z.infer<typeof businessRegistryRecordSchema>;
