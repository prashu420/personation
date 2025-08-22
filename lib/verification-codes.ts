// Shared in-memory storage for verification codes
interface VerificationData {
  code: string;
  expires: number;
  userId: number;
}

// Use global variable to ensure persistence across API calls
declare global {
  var verificationCodes: Map<string, VerificationData> | undefined;
}

// Initialize global storage if it doesn't exist
if (!global.verificationCodes) {
  global.verificationCodes = new Map<string, VerificationData>();
}

class VerificationCodeManager {
  private get codes() {
    return global.verificationCodes!;
  }

  // Store a verification code
  set(email: string, code: string, userId: number, expirationMinutes: number = 2) {
    const expiresAt = Date.now() + (expirationMinutes * 60 * 1000);
    this.codes.set(email, {
      code,
      expires: expiresAt,
      userId
    });

    console.log(`[VerificationCodeManager] Stored code for ${email}: ${code} (expires: ${new Date(expiresAt)})`);
    console.log(`[VerificationCodeManager] Total codes stored: ${this.codes.size}`);

    // Clean up expired codes
    this.cleanup();
  }

  // Get a verification code
  get(email: string): VerificationData | null {
    console.log(`[VerificationCodeManager] Looking for code for ${email}`);
    console.log(`[VerificationCodeManager] Total codes in storage: ${this.codes.size}`);
    console.log(`[VerificationCodeManager] All emails in storage:`, Array.from(this.codes.keys()));

    const data = this.codes.get(email);

    if (!data) {
      console.log(`[VerificationCodeManager] No code found for ${email}`);
      return null;
    }

    // Check if expired
    if (Date.now() > data.expires) {
      console.log(`[VerificationCodeManager] Code for ${email} has expired`);
      this.codes.delete(email);
      return null;
    }

    console.log(`[VerificationCodeManager] Found valid code for ${email}: ${data.code}`);
    return data;
  }

  // Verify a code
  verify(email: string, code: string): { valid: boolean; userId?: number } {
    console.log(`[VerificationCodeManager] Verifying code ${code} for ${email}`);
    const data = this.get(email);

    if (!data) {
      console.log(`[VerificationCodeManager] Verification failed: no data found`);
      return { valid: false };
    }

    if (data.code !== code) {
      console.log(`[VerificationCodeManager] Verification failed: code mismatch. Expected: ${data.code}, Got: ${code}`);
      return { valid: false };
    }

    console.log(`[VerificationCodeManager] Verification successful for ${email}`);
    return { valid: true, userId: data.userId };
  }

  // Delete a code (after successful password reset)
  delete(email: string) {
    this.codes.delete(email);
  }

  // Clean up expired codes
  private cleanup() {
    const now = Date.now();
    const expiredEmails: string[] = [];

    this.codes.forEach((data, email) => {
      if (now > data.expires) {
        expiredEmails.push(email);
      }
    });

    expiredEmails.forEach(email => {
      this.codes.delete(email);
    });
  }

  // Get all codes (for debugging)
  getAll() {
    const result: Array<{
      email: string;
      code: string;
      expires: Date;
      userId: number;
      isExpired: boolean;
    }> = [];

    this.codes.forEach((data, email) => {
      result.push({
        email,
        code: data.code,
        expires: new Date(data.expires),
        userId: data.userId,
        isExpired: Date.now() > data.expires
      });
    });

    return result;
  }
}

// Create a singleton instance
const verificationCodeManager = new VerificationCodeManager();

export default verificationCodeManager;
