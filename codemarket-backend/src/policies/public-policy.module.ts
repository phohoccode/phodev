import { Module } from "@nestjs/common";
import { PublicPolicyService } from "./public-policy.service";

@Module({
  providers: [PublicPolicyService],
  exports: [PublicPolicyService],
})
export class PublicPolicyModule {}
