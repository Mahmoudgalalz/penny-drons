import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';
import { users } from '../database/schema';
import { eq } from 'drizzle-orm';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    const db = this.databaseService.getDb();

    // Find or create user
    let user = await db.query.users.findFirst({
      where: eq(users.name, loginDto.name),
    });

    if (!user) {
      const [newUser] = await db
        .insert(users)
        .values({
          name: loginDto.name,
          type: loginDto.type,
        })
        .returning();
      user = newUser;
    }

    // Generate JWT token
    const payload = {
      userId: user.id,
      name: user.name,
      type: user.type,
    };

    const token = this.jwtService.sign(payload);

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        type: user.type,
      },
    };
  }

  async validateUser(payload: { userId: number; name: string; type: string }) {
    const db = this.databaseService.getDb();
    const user = await db.query.users.findFirst({
      where: eq(users.id, payload.userId),
    });
    return user;
  }
}
