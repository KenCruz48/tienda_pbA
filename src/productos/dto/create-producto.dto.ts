import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductoDto {
  @ApiProperty({
    description: 'Nombre del producto',
    example: 'Agua mineral',
    maxLength: 150,
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre del producto es obligatorio' })
  @MaxLength(150, { message: 'El nombre no puede tener más de 150 caracteres' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Descripción del producto',
    example: 'Botella de 500 ml',
  })
  @IsString({ message: 'La descripción debe ser una cadena de texto' })
  @IsOptional()
  descripcion?: string;

  @ApiProperty({
    description: 'Precio del producto, hasta 2 decimales',
    example: 1.5,
    minimum: 0,
    exclusiveMinimum: true,
    maximum: 99999999.99,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El precio debe ser un número con máximo 2 decimales' },
  )
  @IsPositive({ message: 'El precio debe ser un número positivo mayor a 0' })
  @Max(99999999.99, { message: 'El precio no puede ser mayor a 99999999.99' })
  precio: number;

  @ApiPropertyOptional({
    description: 'Unidades disponibles en inventario',
    example: 20,
    minimum: 0,
    maximum: 2147483647,
    type: Number,
  })
  @IsInt({ message: 'El stock debe ser un número entero' })
  @Min(0, { message: 'El stock no puede ser menor a 0' })
  @Max(2147483647, { message: 'El stock no puede ser mayor a 2147483647' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  stock?: number;

  @ApiProperty({
    description: 'ID de la categoría del producto',
    example: 1,
    type: Number,
    minimum: 1,
  })
  @IsInt({ message: 'El categoriaId debe ser un número entero' })
  @IsPositive({ message: 'El categoriaId debe ser mayor a 0' })
  @IsNotEmpty({
    message:
      'El categoriaId es obligatorio para asociar el producto a una categoría',
  })
  categoriaId: number;
}
