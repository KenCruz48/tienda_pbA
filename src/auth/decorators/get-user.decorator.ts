import { createParamDecorator, ExecutionContext, InternalServerErrorException } from "@nestjs/common";
import { UsuarioEntity } from "src/usuarios/entities/usuario.entity";
import type { Request } from 'express';

export const GetUser = createParamDecorator(
    (data: keyof UsuarioEntity | undefined, ctx: ExecutionContext) => {
        const request = ctx.switchToHttp().getRequest<Request & { user?: UsuarioEntity }>();
        const user = request.user;

        if (!user){
            throw new InternalServerErrorException('No se pudo obtener el usuario de la petición');
        };

        return data ? user[data] : user;
    }
)
