import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { normalizeCnpj } from './cnpj';

export class SaveCompanyProfileDto {
  @Transform(({ value }) => typeof value === 'string' ? normalizeCnpj(value) : value)
  @IsString()
  @Matches(/^[A-Z0-9]{12}\d{2}$/, { message: 'Informe um CNPJ válido de 14 caracteres.' })
  cnpj!: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  legalName?: string;

  @IsOptional() @IsString() @MaxLength(200) tradeName?: string | null;
  @IsOptional() @IsString() @MaxLength(40) registrationStatus?: string | null;
  @IsOptional() @IsString() @MaxLength(40) companyType?: string | null;
  @IsOptional() @IsString() @MaxLength(40) size?: string | null;
  @IsOptional() @IsString() @MaxLength(10) openingDate?: string | null;
  @IsOptional() @IsString() @MaxLength(32) mainActivityCode?: string | null;
  @IsOptional() @IsString() @MaxLength(200) mainActivityDescription?: string | null;
  @IsOptional() @IsString() @MaxLength(160) street?: string | null;
  @IsOptional() @IsString() @MaxLength(40) number?: string | null;
  @IsOptional() @IsString() @MaxLength(80) complement?: string | null;
  @IsOptional() @IsString() @MaxLength(100) district?: string | null;
  @IsOptional() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @IsString() @Length(2, 2) state?: string | null;
  @IsOptional() @IsString() @MaxLength(8) postalCode?: string | null;
}
