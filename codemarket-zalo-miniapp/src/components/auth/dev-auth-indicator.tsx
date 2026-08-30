import { Text } from 'zmp-ui';
import { DEV_AUTH_ENABLED } from '@/services/auth';

export function DevAuthIndicator() {
  if (!DEV_AUTH_ENABLED) return null;
  return <Text className="dev-auth-indicator">DEV AUTH - browser simulator</Text>;
}
