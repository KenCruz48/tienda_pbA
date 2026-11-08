import { IsEmail, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class SolicitarOtpDto {
    @ApiProperty({
        description: 'Correo electrónico asociado a la cuenta para solicitar el código OTP',
        example: 'ana@example.com',
    })
    @IsEmail()
    @IsNotEmpty()
    email!: string;
}