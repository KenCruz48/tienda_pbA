import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { SolicitarOtpDto } from './dto/solicitar-dto';
import { LoginOtpDto } from './dto/login-otp.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { GetUser } from './decorators/get-user.decorator';
import { UsuarioEntity } from 'src/usuarios/entities/usuario.entity';
import {
    ApiBearerAuth,
    ApiBadRequestResponse,
    ApiCreatedResponse,
    ApiConflictResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

@Controller('auth')
@ApiTags('Autenticación')
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @Post('register')
    @ApiOperation({ summary: 'Registrar un usuario' })
    @ApiCreatedResponse({
        description: 'Usuario registrado exitosamente',
        schema: {
            example: {
                message: 'Usuario registrado exitosamente',
                user: { id: 1, nombre: 'Ana Pérez', email: 'ana@example.com', rolId: 1 },
            },
        },
    })
    @ApiBadRequestResponse({ description: 'Los datos enviados no son válidos' })
    @ApiConflictResponse({ description: 'El correo electrónico ya está registrado' })
    @ApiNotFoundResponse({ description: 'El rol asignado no existe' })
    register(@Body() registerDto: RegisterDto) {
        return this.authService.register(registerDto);
    }

    @Post('login')
    @HttpCode(HttpStatus.OK) //200 en lugar de 201
    @ApiOperation({ summary: 'Iniciar sesión' })
    @ApiOkResponse({
        description: 'Inicio de sesión exitoso',
        schema: {
            example: {
                message: 'Inicio de Sesion exitoso',
                access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
            },
        },
    })
    @ApiBadRequestResponse({ description: 'Los datos enviados no son válidos' })
    @ApiUnauthorizedResponse({ description: 'Credenciales inválidas o cuenta inactiva' })
    login(@Body() loginDto: LoginDto){
        return this.authService.login(loginDto)
    }

    @Post('solicitar-otp')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Solicitar código OTP' })
    @ApiOkResponse({
        description: 'Código OTP enviado exitosamente al correo electrónico',
        schema: {
            example: {
                message: 'Código OTP enviado exitosamente al correo electrónico',
            },
        },
    })
    @ApiBadRequestResponse({ description: 'El correo electrónico enviado no es válido' })
    @ApiUnauthorizedResponse({ description: 'El correo no está registrado o la cuenta está inactiva' })
    solicitarOtp(@Body() solicitarOtpDto: SolicitarOtpDto) {
        return this.authService.solicitarCodigoOtp(solicitarOtpDto);
    }

    @Post('login-otp')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Iniciar sesión con código OTP' })
    @ApiOkResponse({
        description: 'Inicio de sesión con OTP exitoso',
        schema: {
            example: {
                message: 'Inicio de sesión exitoso',
                access_token: '******',
            },
        },
    })
    @ApiBadRequestResponse({ description: 'El correo o el código OTP no son válidos' })
    @ApiUnauthorizedResponse({ description: 'Código OTP inválido, expirado o cuenta inactiva' })
    loginOtp(@Body() loginOtpDto: LoginOtpDto) {
        return this.authService.loginOtp(loginOtpDto);
    }

    //Crear la ruta de auth/perfil

    @Get('perfil')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('bearer')
    @ApiOperation({ summary: 'Obtener el perfil del usuario autenticado' })
    @ApiOkResponse({
        description: 'Perfil del usuario obtenido con éxito',
        schema: {
            example: {
                message: 'Perfil del usuario obtenido con exito',
                usuario: { id: 1, nombre: 'Ana Pérez', email: 'ana@example.com', activo: true, rolId: 1 },
            },
        },
    })
    @ApiUnauthorizedResponse({ description: 'Token ausente, inválido o expirado' })
    getPerfil(@GetUser() usuario: UsuarioEntity) {
        return {
            message: 'Perfil del usuario obtenido con exito',
            usuario: {
                id: usuario.id,
                nombre: usuario.nombre,
                email: usuario.email,
                activo: usuario.activo,
                rolId: usuario.rolId,
                rol: usuario.rol,
                createdAt: usuario.createdAt,
                updatedAt: usuario.updatedAt,
            }
        }
    }
}
