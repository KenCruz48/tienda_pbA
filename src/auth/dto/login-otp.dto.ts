import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches } from 'class-validator';

export class LoginOtpDto {
    @ApiProperty({
        description: 'Correo electrónico asociado a la cuenta',
        example: 'ana@example.com',
        format: 'email',
    })
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @ApiProperty({
        description: 'Código OTP de un solo uso',
        example: '123456',
        pattern: '^\\d{6}$',
        minLength: 6,
        maxLength: 6,
    })
    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{6}$/)
    otpcode!: string;
}
