import {
  multiFactor,
  TotpMultiFactorGenerator,
  type TotpSecret,
} from 'firebase/auth';
import { auth } from '../firebase';
import { userProfileService } from './firestoreService';
import { SCHEMA } from '../config/schemaConfig';

export const mfaService = {
  async startEnrollment(appTitle: string): Promise<{ secret: TotpSecret; qrUrl: string }> {
    const user = auth.currentUser!;
    const session = await multiFactor(user).getSession();
    const secret = await TotpMultiFactorGenerator.generateSecret(session);
    const qrUrl = secret.generateQrCodeUrl(user.email || user.uid, appTitle);
    return { secret, qrUrl };
  },

  async confirmEnrollment(secret: TotpSecret, otp: string): Promise<void> {
    const user = auth.currentUser!;
    const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, otp);
    await multiFactor(user).enroll(assertion, '身份驗證器 (TOTP)');
    await userProfileService.updateFields(user.uid, {
      [SCHEMA.users.mfaEnabled]: true,
      [SCHEMA.users.mfaResetRequired]: false,
    });
  },

  async disableMfa(): Promise<void> {
    const user = auth.currentUser!;
    const factors = multiFactor(user).enrolledFactors;
    for (const f of factors) {
      await multiFactor(user).unenroll(f);
    }
    await userProfileService.updateFields(user.uid, {
      [SCHEMA.users.mfaEnabled]: false,
    });
  },
};
