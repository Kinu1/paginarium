import { expect, request as playwrightRequest, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

export const web = process.env.PAGINARIUM_TEST_WEB || "http://localhost:5173";
export const api = web + "/api";
export const formHeaders = { Origin: web };
const emulator = process.env.PAGINARIUM_TEST_AUTH || "http://127.0.0.1:9099";
const identity = emulator + "/identitytoolkit.googleapis.com/v1/accounts:";

export async function emailCodes(request: APIRequestContext, email: string, requestType: string) {
  const response = await request.get(emulator + "/emulator/v1/projects/demo-paginarium/oobCodes");
  expect(response.ok()).toBeTruthy();
  const { oobCodes } = await response.json();
  return (oobCodes ?? []).filter((item: { email: string; requestType: string }) =>
    item.email === email && item.requestType === requestType).map((item: { oobCode: string }) => item.oobCode) as string[];
}

export async function sessionHeaders(email: string, password: string) {
  const login = await playwrightRequest.newContext();
  try {
    const response = await login.post(api + "/auth/login", {
      headers: formHeaders,
      data: { email, password },
    });
    expect(response.ok()).toBeTruthy();
    const { user } = await response.json();
    const cookie = response.headersArray().find(header => header.name.toLowerCase() === "set-cookie");
    expect(cookie).toBeDefined();
    return { uid: user.uid as string, cookie: cookie!.value, headers: { ...formHeaders, Cookie: cookie!.value.split(";")[0] } };
  } finally {
    await login.dispose();
  }
}

export async function leitor(request: APIRequestContext) {
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const response = await request.post(identity + "signUp?key=demo-local", {
    data: { email, password, returnSecureToken: true },
  });
  expect(response.status()).toBe(200);
  const { idToken } = await response.json();
  const send = await request.post(identity + "sendOobCode?key=demo-local", {
    data: { requestType: "VERIFY_EMAIL", idToken },
  });
  expect(send.ok()).toBeTruthy();
  const [oobCode] = await emailCodes(request, email, "VERIFY_EMAIL");
  expect(oobCode).toBeTruthy();
  const confirmed = await request.post(identity + "update?key=demo-local", { data: { oobCode } });
  expect(confirmed.ok()).toBeTruthy();
  return { email, password, ...(await sessionHeaders(email, password)) };
}
export async function entrar(
  page: Page,
  user: { email: string; password: string },
) {
  await page.goto(web + '/app');
  await preencherLogin(page, user);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Gerenciar conta", exact: true }),
  ).toBeVisible();
}

export async function preencherLogin(page: Page, user: { email: string; password: string }) {
  await page
    .getByRole("button", { name: "Entrar na minha conta", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("E-mail", { exact: true }).fill(user.email);
  await dialog.getByLabel("Senha", { exact: true }).fill(user.password);
  await dialog.getByRole("button", { name: "Entrar", exact: true }).click();
}
