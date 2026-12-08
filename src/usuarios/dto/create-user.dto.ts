import { IsEmail, IsInt, IsNotEmpty, IsString, MaxLength, Min, MinLength } from "class-validator";
import { ApiProperty } from '@nestjs/swagger';

export class CreateUserDto {
    @ApiProperty({ description: 'Nombre del usuario', example: 'Ana Pérez', maxLength: 100 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    nombre!: string;

    @ApiProperty({ description: 'Correo electrónico', example: 'ana@example.com', format: 'email', maxLength: 150 })
    @IsString()
    @IsEmail()
    @MaxLength(150)
    email!: string

    @ApiProperty({ description: 'Contraseña (mínimo 6 caracteres)', example: 'Secreto123', minLength: 6, format: 'password', writeOnly: true })
    @IsString()
    @MinLength(6)
    password!: string;

    @ApiProperty({ description: 'ID del rol asignado', example: 1, type: 'integer', minimum: 1 })
    @IsInt()
    @Min(1)
    rolId!: number;


}
