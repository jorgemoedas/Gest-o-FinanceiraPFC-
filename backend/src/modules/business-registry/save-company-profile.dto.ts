import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { normalizeCnpj } from './cnpj';

function emptyTextToNull(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed || null;
}

function emptyUpperTextToNull(value: unknown): unknown {
  const normalized = emptyTextToNull(value);
  return typeof normalized === 'string' ? normalized.toUpperCase() : normalized;
}

const stateValidationMessage = 'A UF deve conter exatamente 2 letras.';

export class SaveCompanyProfileDto {
  @Transform(({ value }) => typeof value === 'string' ? normalizeCnpj(value) : value)
  @IsString({ message: 'Informe um CNPJ válido.' })
  @Matches(/^[A-Z0-9]{12}\d{2}$/, { message: 'Informe um CNPJ válido com 14 caracteres.' })
  cnpj!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString({ message: 'Informe a razão social da empresa.' })
  @Length(1, 200, { message: 'A razão social deve conter entre 1 e 200 caracteres.' })
  legalName!: string;

  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O nome fantasia deve ser um texto válido.' }) @MaxLength(200, { message: 'O nome fantasia deve ter no máximo 200 caracteres.' }) tradeName?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'A situação cadastral deve ser um texto válido.' }) @MaxLength(40, { message: 'A situação cadastral deve ter no máximo 40 caracteres.' }) registrationStatus?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O tipo de empresa deve ser um texto válido.' }) @MaxLength(40, { message: 'O tipo de empresa deve ter no máximo 40 caracteres.' }) companyType?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O porte deve ser um texto válido.' }) @MaxLength(40, { message: 'O porte deve ter no máximo 40 caracteres.' }) size?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'A data de início deve ser um texto válido.' }) @MaxLength(10, { message: 'A data de início deve ter no máximo 10 caracteres.' }) openingDate?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O CNAE deve ser um texto válido.' }) @MaxLength(32, { message: 'O CNAE deve ter no máximo 32 caracteres.' }) mainActivityCode?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'A atividade principal deve ser um texto válido.' }) @MaxLength(200, { message: 'A atividade principal deve ter no máximo 200 caracteres.' }) mainActivityDescription?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O logradouro deve ser um texto válido.' }) @MaxLength(160, { message: 'O logradouro deve ter no máximo 160 caracteres.' }) street?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O número deve ser um texto válido.' }) @MaxLength(40, { message: 'O número deve ter no máximo 40 caracteres.' }) number?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O complemento deve ser um texto válido.' }) @MaxLength(80, { message: 'O complemento deve ter no máximo 80 caracteres.' }) complement?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O bairro deve ser um texto válido.' }) @MaxLength(100, { message: 'O bairro deve ter no máximo 100 caracteres.' }) district?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'A cidade deve ser um texto válido.' }) @MaxLength(100, { message: 'A cidade deve ter no máximo 100 caracteres.' }) city?: string | null;
  @Transform(({ value }) => emptyUpperTextToNull(value))
  @IsOptional() @IsString({ message: stateValidationMessage }) @Length(2, 2, { message: stateValidationMessage }) @Matches(/^[A-Z]{2}$/, { message: stateValidationMessage }) state?: string | null;
  @Transform(({ value }) => emptyTextToNull(value))
  @IsOptional() @IsString({ message: 'O CEP deve ser um texto válido.' }) @MaxLength(8, { message: 'O CEP deve ter no máximo 8 caracteres.' }) postalCode?: string | null;
}
