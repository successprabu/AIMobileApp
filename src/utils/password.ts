/** Same rules as the server (PasswordHash.Problem), so the reason shows before sending. */
const EASY = ["12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "12341234", "11223344", "password", "password1",
  "password@123", "passw0rd", "qwerty123", "qwertyui", "abcd1234", "abc12345", "iloveyou", "welcome1", "welcome@123", "admin123", "admin@123",
  "india123", "india@123", "letmein1", "mysuccess", "moitech1", "digimoi1", "88888888", "99999999", "12121212", "123123123", "1q2w3e4r"];
export function passwordProblem(pw: string, phone: string): { key: string; text: string } | null {
  if (!pw || pw.length < 8) return { key: "password_too_short", text: "The password needs at least 8 characters." };
  if (pw.length > 64) return { key: "password_too_long", text: "The password is too long (64 characters at most)." };
  if (pw.trim() !== pw) return { key: "password_space", text: "The password cannot start or end with a space." };
  if (EASY.includes(pw.toLowerCase()) || new Set(pw).size <= 2) return { key: "password_too_easy", text: "This password is too easy to guess. Choose a different one." };
  if (phone && pw.includes(phone)) return { key: "password_has_mobile", text: "Do not use your mobile number as the password." };
  return null;
}
