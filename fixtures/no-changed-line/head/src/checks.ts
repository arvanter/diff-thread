export function checkName(name: string): boolean {
  return name.length > 0;
}

/*
export function checkEmail(email: string): boolean {
  return email.includes('@');
}
*/

export function checkPhone(phone: string): boolean {
  return checkName(phone);
}
