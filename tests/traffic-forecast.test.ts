import { CHIRIQUI_TRAFFIC_DISTRICTS } from "@/functions/shared/chiriquiTrafficDistricts";
import { trafficForecast } from "@/functions/src/trafficForecast";

const forecastDate = "2026-11-30";

function firestoreStub(requests?: number, queries?: number) {
  const personal = {};
  const daily = { collection: () => ({ doc: () => personal }) };
  const transaction = {
    getAll: jest.fn().mockResolvedValue([{ get: () => requests }, { get: () => queries }]),
    set: jest.fn(),
  };
  const runTransaction = jest.fn((callback: (value: typeof transaction) => unknown) => callback(transaction));
  const db = { collection: () => ({ doc: () => daily }), runTransaction } as unknown as Parameters<typeof trafficForecast>[0];
  return { db, daily, personal, runTransaction, transaction };
}

describe("pronóstico de tráfico por distrito", () => {
  const apiKey = process.env.GOOGLE_ROUTES_TRAFFIC_API_KEY;

  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-29T17:00:00Z"));
    process.env.GOOGLE_ROUTES_TRAFFIC_API_KEY = "test-key";
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (apiKey === undefined) delete process.env.GOOGLE_ROUTES_TRAFFIC_API_KEY;
    else process.env.GOOGLE_ROUTES_TRAFFIC_API_KEY = apiKey;
  });

  it.each(CHIRIQUI_TRAFFIC_DISTRICTS)("consulta solo los cuatro horarios de $name", async (district) => {
    const { db, daily, personal, transaction } = firestoreStub();
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ routes: [{ duration: "721s" }] }),
    } as Response);

    await expect(trafficForecast(db, "user", forecastDate, district.id)).resolves.toEqual({
      status: 200,
      body: {
        date: forecastDate,
        districtId: district.id,
        hours: [7, 12, 17, 20].map((hour) => ({ hour, minutes: 13 })),
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [, request] of fetchMock.mock.calls) {
      const { origin, destination } = JSON.parse(request?.body as string);
      expect(origin.address).toContain(district.origin);
      expect(destination.address).toContain(district.destination);
      expect(origin.address).toContain("Chiriquí, Panamá");
      expect(destination.address).toContain("Chiriquí, Panamá");
    }
    expect(transaction.set).toHaveBeenCalledWith(daily, { requests: 4 });
    expect(transaction.set).toHaveBeenCalledWith(personal, { queries: 1 });
  });

  it("rechaza distritos de otras provincias antes de reservar consultas", async () => {
    const { db, runTransaction } = firestoreStub();
    const fetchMock = jest.spyOn(globalThis, "fetch");

    await expect(trafficForecast(db, "user", forecastDate, "atalaya")).resolves.toMatchObject({ status: 400 });
    expect(runTransaction).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("permite la novena consulta y reservar las últimas cuatro solicitudes", async () => {
    const { db, daily, personal, transaction } = firestoreStub(68, 8);
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ routes: [{ duration: "721s" }] }),
    } as Response);

    await expect(trafficForecast(db, "user", forecastDate, "david")).resolves.toMatchObject({ status: 200 });
    expect(transaction.set).toHaveBeenCalledWith(daily, { requests: 72 });
    expect(transaction.set).toHaveBeenCalledWith(personal, { queries: 9 });
  });

  it.each([
    { requests: 36, queries: 9, message: "Ya usaste tus 9 consultas" },
    { requests: 72, queries: 1, message: "Se agotaron las consultas de tráfico disponibles para la app" },
  ])("informa el límite alcanzado con $requests solicitudes y $queries consultas", async ({ requests, queries, message }) => {
    const { db, transaction } = firestoreStub(requests, queries);
    const fetchMock = jest.spyOn(globalThis, "fetch");

    await expect(trafficForecast(db, "user", forecastDate, "david")).resolves.toMatchObject({
      status: 429,
      body: { error: expect.stringContaining(message) },
    });
    expect(transaction.set).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("devuelve solo David a las versiones que consultan por fecha", async () => {
    const { db } = firestoreStub();
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ routes: [{ duration: "721s" }] }),
    } as Response);

    await expect(trafficForecast(db, "user", forecastDate)).resolves.toEqual({
      status: 200,
      body: {
        date: forecastDate,
        corridors: [{ label: "David", hours: [7, 12, 17, 20].map((hour) => ({ hour, minutes: 13 })) }],
      },
    });
  });
});
