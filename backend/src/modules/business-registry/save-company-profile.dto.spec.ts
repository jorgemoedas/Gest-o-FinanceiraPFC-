import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SaveCompanyProfileDto } from './save-company-profile.dto';

describe('SaveCompanyProfileDto', () => {
  const required = { cnpj: '11.378.117/0001-20', legalName: 'Empresa Exemplo Ltda.' };

  it('aceita campos opcionais vazios e os transforma em nulos', async () => {
    const dto = plainToInstance(SaveCompanyProfileDto, {
      ...required,
      tradeName: ' ', registrationStatus: '', street: '', city: '  ', state: ''
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.tradeName).toBeNull();
    expect(dto.registrationStatus).toBeNull();
    expect(dto.street).toBeNull();
    expect(dto.city).toBeNull();
    expect(dto.state).toBeNull();
  });

  it('normaliza a UF preenchida e retorna erro em português para UF inválida', async () => {
    const dto = plainToInstance(SaveCompanyProfileDto, { ...required, state: ' s ' });
    const errors = await validate(dto);

    expect(dto.state).toBe('S');
    expect(errors.flatMap((error) => Object.values(error.constraints ?? {}))).toContain('A UF deve conter exatamente 2 letras.');
  });
});
