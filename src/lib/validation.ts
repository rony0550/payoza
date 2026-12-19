import { z } from 'zod';

export const registrationProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name cannot exceed 120 characters.'),
  phone: z
    .string()
    .trim()
    .min(6, 'Enter a valid phone number.')
    .max(32, 'Phone number cannot exceed 32 characters.')
    .regex(/^[+0-9()\-\s]+$/, 'Phone number contains invalid characters.'),
  acceptTerms: z
    .boolean()
    .refine((val) => val === true, 'You must accept the Payoza Terms and Policies.'),
});

export type RegistrationProfileInput = z.infer<typeof registrationProfileSchema>;

export const emailRegistrationSchema = registrationProfileSchema
  .extend({
    email: z
      .string()
      .trim()
      .email('Enter a valid email address.')
      .max(254, 'Email is too long.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password cannot exceed 128 characters.')
      .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
      .regex(/[0-9]/, 'Password must contain at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type EmailRegistrationInput = z.infer<typeof emailRegistrationSchema>;

export const emailLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export type EmailLoginInput = z.infer<typeof emailLoginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name cannot exceed 120 characters.'),
  phone: z
    .string()
    .trim()
    .max(32, 'Phone number cannot exceed 32 characters.')
    .regex(/^[+0-9()\-\s]*$/, 'Phone number contains invalid characters.'),
  timezone: z
    .string()
    .trim()
    .min(1, 'Timezone is required.')
    .max(64, 'Timezone cannot exceed 64 characters.'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Enter your current password to verify your identity.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128, 'Password cannot exceed 128 characters.')
      .regex(/[A-Za-z]/, 'New password must contain at least one letter.')
      .regex(/[0-9]/, 'New password must contain at least one number.'),
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match.',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const addMoneySchema = z.object({
  amountUsd: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid USD amount (up to 2 decimal places).'),
  paymentMethodCode: z
    .string()
    .trim()
    .min(2, 'Select a payment method.')
    .max(40),
  senderReference: z
    .string()
    .trim()
    .min(2, 'Sender account or reference is required.')
    .max(120),
  externalTransactionId: z
    .string()
    .trim()
    .min(2, 'Transaction ID is required.')
    .max(120),
  paymentDate: z
    .string()
    .trim()
    .min(4, 'Payment date is required.')
    .max(40),
  proofUrl: z.string().trim().max(512).optional(),
  note: z.string().trim().max(500).optional(),
});

export type AddMoneyInput = z.infer<typeof addMoneySchema>;

export const paymentCheckoutSchema = z.object({
  websiteId: z.string().trim().min(1, 'Select a verified website.'),
  orderId: z.string().trim().min(2, 'Order ID is required.').max(128),
  serviceName: z.string().trim().min(2, 'Service name is required.').max(160),
  subscriptionPlan: z.string().trim().max(120).optional(),
  amountUsd: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid USD amount.'),
});

export type PaymentCheckoutInput = z.infer<typeof paymentCheckoutSchema>;

export const websiteCheckoutRequestSchema = z.object({
  websiteId: z.string().trim().min(1, 'Select an owned website.'),
  customerEmail: z
    .string()
    .trim()
    .email('Enter your valid Payoza Gmail / email address.')
    .max(254, 'Email is too long.'),
  amountUsd: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid USD amount (up to 2 decimal places).'),
  serviceName: z.string().trim().min(2).max(160).optional(),
  orderId: z.string().trim().min(2).max(128).optional(),
});

export type WebsiteCheckoutRequestInput = z.infer<
  typeof websiteCheckoutRequestSchema
>;

export const otpVerifySchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the exact 6-digit One-Time OTP from Payoza.'),
});

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

