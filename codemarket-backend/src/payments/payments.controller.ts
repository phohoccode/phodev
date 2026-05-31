import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { MockPaymentDto } from './dto/mock-payment.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('payments/mock')
  @ApiOperation({ summary: 'Mock payment and update order status when successful' })
  @ApiOkResponse({ description: 'Payment record' })
  payMock(@CurrentUser('id') userId: string, @Body() dto: MockPaymentDto) {
    return this.paymentsService.payMock(userId, dto);
  }

  @Get('payments/:id')
  @ApiOperation({ summary: 'Get payment detail' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') paymentId: string) {
    return this.paymentsService.findOne(user.id, user.role, paymentId);
  }

  @Get('orders/:orderId/payments')
  @ApiOperation({ summary: 'Get payments for an order' })
  findByOrder(@CurrentUser() user: AuthenticatedUser, @Param('orderId') orderId: string) {
    return this.paymentsService.findByOrder(user.id, user.role, orderId);
  }
}
