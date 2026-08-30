import 'dotenv/config';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { MailModule } from '../mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { ZaloAuthService } from './providers/zalo/zalo-auth.service';
import { ZaloClientService } from './providers/zalo/zalo-client.service';
import { DevAuthController } from './dev-auth.controller';

const devControllers = process.env.NODE_ENV === 'development' ? [DevAuthController] : [];

@Module({
  imports: [
    UsersModule,
    MailModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}),
  ],
  controllers: [AuthController, ...devControllers],
  providers: [AuthService, JwtStrategy, ZaloAuthService, ZaloClientService],
  exports: [AuthService],
})
export class AuthModule {}
