import { createHash, randomBytes } from 'node:crypto';
import ExcelJS from 'exceljs';
import type { EntityManager } from 'typeorm';
import AppDataSource from '../database/data-source.js';
import {
  ContractorApplicationSchema,
  ContractorFlightSchema,
  ContractorRouteSchema,
  ContractorSchema,
  ContractorTariffHistorySchema,
  NotificationSchema,
  RegularFlightTemplateSchema,
  TariffChangeRequestSchema,
  type Contractor,
  type ContractorFlight,
  type ScheduleRow,
} from '../database/schemas/contractor.schema.js';
import {
  PostOfficeSchema,
  type PostOffice,
} from '../database/schemas/post-office.schema.js';
import { PostalItemEventSchema } from '../database/schemas/postal-item-event.schema.js';
import type { PostalItemStatusCode } from '../database/schemas/postal-item-status.schema.js';
import { PostalItemTypeSchema } from '../database/schemas/postal-item-type.schema.js';
import {
  PostalItemSchema,
  type CarrierStatus,
} from '../database/schemas/postal-item.schema.js';
import {
  UserSchema,
  type User,
  type UserRole,
} from '../database/schemas/user.schema.js';
import { hashPassword } from '../lib/password.js';
import {
  calculateReward,
  ContractorAssignmentService,
} from '../modules/contractors/assignment.service.js';
import {
  createScheduleTemplate,
  parseScheduleWorkbook,
  routesFromSchedule,
} from '../modules/contractors/schedule-xlsx.js';

const EMAIL_DOMAIN = 'postal-demo.example';
const HOUR = 60 * 60 * 1000;
const CITY_DATA = [
  {
    key: 'minsk',
    name: 'Минск',
    index: 220970,
    office: 'пр-т Независимости, 58',
    warehouse: 'ул. Промышленная, 12',
    residential: 'ул. Сурганова',
    operator: 'Лариса Савченко',
    warehouseOperator: 'Олег Гриневич',
    distance: 0,
  },
  {
    key: 'brest',
    name: 'Брест',
    index: 224970,
    office: 'ул. Советская, 42',
    warehouse: 'ул. Московская, 18',
    residential: 'ул. Янки Купалы',
    operator: 'Илона Петрович',
    warehouseOperator: 'Василий Кучук',
    distance: 350,
  },
  {
    key: 'grodno',
    name: 'Гродно',
    index: 230970,
    office: 'ул. Ожешко, 21',
    warehouse: 'ул. Победы, 15',
    residential: 'ул. Пушкина',
    operator: 'Инна Станкевич',
    warehouseOperator: 'Анатолий Миронов',
    distance: 280,
  },
  {
    key: 'vitebsk',
    name: 'Витебск',
    index: 210970,
    office: 'ул. Ленина, 34',
    warehouse: 'Московский пр-т, 16',
    residential: 'ул. Чкалова',
    operator: 'Галина Литвинова',
    warehouseOperator: 'Евгений Денисов',
    distance: 290,
  },
  {
    key: 'mogilev',
    name: 'Могилёв',
    index: 212970,
    office: 'ул. Первомайская, 24',
    warehouse: 'ул. Челюскинцев, 10',
    residential: 'ул. Крупской',
    operator: 'Лидия Фролова',
    warehouseOperator: 'Константин Боровик',
    distance: 200,
  },
  {
    key: 'gomel',
    name: 'Гомель',
    index: 246970,
    office: 'ул. Советская, 67',
    warehouse: 'Речицкий пр-т, 11',
    residential: 'ул. Барыкина',
    operator: 'Тамара Егорова',
    warehouseOperator: 'Илья Чернов',
    distance: 310,
  },
];

const CLIENT_NAMES = [
  'Анна Ковалёва',
  'Алексей Морозов',
  'Елена Новик',
  'Максим Бондаренко',
  'Ольга Соколова',
  'Дмитрий Козлов',
  'Мария Савицкая',
  'Артём Кравцов',
  'Наталья Иванова',
  'Павел Руденко',
  'Виктория Левченко',
  'Игорь Макаров',
  'Татьяна Бриль',
  'Андрей Гончар',
  'Кристина Жукова',
  'Сергей Климов',
  'Алина Сидорова',
  'Роман Лис',
  'Юлия Белова',
  'Вадим Орлов',
  'Светлана Романова',
  'Никита Павлов',
  'Дарья Волкова',
  'Александр Фёдоров',
  'Ирина Дрозд',
  'Денис Киселёв',
  'Полина Козак',
  'Михаил Лапицкий',
  'Софья Кузнецова',
  'Владимир Шевчук',
  'Екатерина Мельник',
  'Виталий Яковлев',
  'Вероника Зайцева',
  'Антон Костюк',
  'Людмила Ярош',
  'Виктор Карпов',
];

const CARRIER_DATA = [
  {
    name: 'ООО «БелТранс Экспресс»',
    contact: 'Александр Михайлов',
    transport: 'Грузовой автомобиль',
    kg: '2.40',
    distance: '3.50',
  },
  {
    name: 'ООО «Регион Карго»',
    contact: 'Виктория Павлова',
    transport: 'Микроавтобус',
    kg: '3.10',
    distance: '0.00',
  },
  {
    name: 'ООО «Север-Юг Логистик»',
    contact: 'Дмитрий Левченко',
    transport: 'Грузовой автомобиль',
    kg: '2.80',
    distance: '2.75',
  },
];

const DELIVERY_FLOW = [
  'created',
  'accepted',
  'to_warehouse',
  'at_warehouse',
  'handed_to_contractor',
  'in_transit',
  'delivered_to_office',
  'issued',
] as const satisfies readonly PostalItemStatusCode[];
const DEMO_STATUSES: PostalItemStatusCode[] = [
  ...DELIVERY_FLOW,
  'cancelled',
  'rejected',
  'returned',
];

interface City {
  key: string;
  name: string;
  distance: number;
  office: PostOffice;
  warehouse: PostOffice;
  operator: User;
  warehouseOperator: User;
  clients: User[];
}

interface Route {
  key: string;
  origin: City;
  destination: City;
  distanceKm: number;
  carrierIndex: number;
}

function demoId(key: string): string {
  const hash = createHash('sha256')
    .update(`postal-demo-v1:${key}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function dateOffset(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR);
}

function demoPhone(number: number): string {
  return `+37529000${String(number).padStart(4, '0')}`;
}

async function createUser(
  manager: EntityManager,
  password: string,
  now: Date,
  login: string,
  role: UserRole,
  fullName: string,
  phone: string,
  address: string | null = null,
  officeId: string | null = null,
  registeredAt = dateOffset(now, -24 * 60),
): Promise<User> {
  const user: User = {
    id: demoId(`user/${login}`),
    email: `${login}@${EMAIL_DOMAIN}`,
    passwordHash: await hashPassword(password),
    role,
    fullName,
    phone,
    address,
    officeId,
    emailVerifiedAt: registeredAt,
    createdAt: registeredAt,
    updatedAt: registeredAt,
  };
  await manager.getRepository(UserSchema).insert(user);
  return user;
}

async function createOffice(
  manager: EntityManager,
  now: Date,
  city: (typeof CITY_DATA)[number],
  warehouse: boolean,
  phone: string,
): Promise<PostOffice> {
  const kind = warehouse ? 'warehouse' : 'office';
  const repository = manager.getRepository(PostOfficeSchema);
  const preferredIndex = String(city.index + (warehouse ? 0 : 1));
  const postIndex = (await repository.existsBy({ postIndex: preferredIndex }))
    ? `DEMO-${preferredIndex}`
    : preferredIndex;
  const office: PostOffice = {
    id: demoId(`office/${city.key}/${kind}`),
    postIndex,
    city: city.name,
    address: warehouse ? city.warehouse : city.office,
    phone,
    isWarehouse: warehouse,
    createdAt: dateOffset(now, -24 * 90),
    updatedAt: dateOffset(now, -24 * 90),
  };
  await repository.insert(office);
  return office;
}

async function seedCities(
  manager: EntityManager,
  password: string,
  now: Date,
): Promise<City[]> {
  const repository = manager.getRepository(PostOfficeSchema);
  const cities: City[] = [];
  for (const [index, city] of CITY_DATA.entries()) {
    const warehouse =
      (await repository
        .createQueryBuilder('office')
        .where('office.isWarehouse = true')
        .andWhere('LOWER(BTRIM(office.city)) = LOWER(:city)', {
          city: city.name,
        })
        .getOne()) ??
      (await createOffice(manager, now, city, true, demoPhone(100 + index)));
    const office = await createOffice(
      manager,
      now,
      city,
      false,
      demoPhone(200 + index),
    );
    const operator = await createUser(
      manager,
      password,
      now,
      `operator.${city.key}`,
      'operator',
      city.operator,
      demoPhone(300 + index),
      null,
      office.id,
    );
    const warehouseOperator = await createUser(
      manager,
      password,
      now,
      `warehouse.${city.key}`,
      'warehouse_operator',
      city.warehouseOperator,
      demoPhone(400 + index),
      null,
      warehouse.id,
    );
    const clients: User[] = [];
    for (let person = 0; person < 6; person += 1) {
      const number = index * 6 + person + 1;
      clients.push(
        await createUser(
          manager,
          password,
          now,
          `client${String(number).padStart(2, '0')}`,
          'client',
          CLIENT_NAMES[number - 1]!,
          demoPhone(500 + number),
          `${city.name}, ${city.residential}, ${person * 3 + 9}, кв. ${person * 7 + 4}`,
          null,
          dateOffset(now, -24 * (60 + person + index)),
        ),
      );
    }
    cities.push({
      key: city.key,
      name: city.name,
      distance: city.distance,
      office,
      warehouse,
      operator,
      warehouseOperator,
      clients,
    });
  }
  return cities;
}

function routesForCities(cities: City[]): Route[] {
  const hub = cities[0]!;
  return cities.slice(1).flatMap((city, index) => [
    {
      key: `${hub.key}-${city.key}`,
      origin: hub,
      destination: city,
      distanceKm: city.distance,
      carrierIndex: index % CARRIER_DATA.length,
    },
    {
      key: `${city.key}-${hub.key}`,
      origin: city,
      destination: hub,
      distanceKm: city.distance,
      carrierIndex: index % CARRIER_DATA.length,
    },
  ]);
}

function scheduleRows(routes: Route[], transportType: string): ScheduleRow[] {
  return routes.map((route, index) => ({
    transportType,
    originCity: route.origin.name,
    destinationCity: route.destination.name,
    departureDay: 4 + index * 3,
    departureTime: '08:00',
    arrivalDay: 4 + index * 3,
    arrivalTime: '15:00',
    arrivalInCurrentMonth: true,
    distanceKm: route.distanceKm,
    maxWeightGrams: 250_000,
  }));
}

async function scheduleWorkbook(rows: ScheduleRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    (await createScheduleTemplate()) as unknown as ExcelJS.Buffer,
  );
  const worksheet = workbook.worksheets[0]!;
  for (const [index, row] of rows.entries()) {
    worksheet.getRow(index + 2).values = [
      row.transportType,
      row.originCity,
      row.departureDay,
      row.departureTime,
      row.destinationCity,
      row.arrivalDay,
      row.arrivalTime,
      row.arrivalInCurrentMonth ? 'Да' : 'Нет',
      row.distanceKm,
      row.maxWeightGrams / 1000,
    ];
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function seedCarriers(
  manager: EntityManager,
  password: string,
  now: Date,
  admin: User,
  routes: Route[],
): Promise<Contractor[]> {
  const carriers: Contractor[] = [];
  for (const [index, data] of CARRIER_DATA.entries()) {
    const key = `carrier${index + 1}`;
    const id = demoId(`contractor/${key}`);
    const applicationId = demoId(`application/${key}`);
    const appliedAt = dateOffset(now, -24 * (55 - index * 5));
    const reviewedAt = dateOffset(appliedAt, 24);
    const user = await createUser(
      manager,
      password,
      now,
      key,
      'contractor',
      data.contact,
      demoPhone(600 + index),
      null,
      null,
      reviewedAt,
    );
    const file = await scheduleWorkbook(
      scheduleRows(
        routes.filter((route) => route.carrierIndex === index),
        data.transport,
      ),
    );
    const rows = await parseScheduleWorkbook(file);
    await manager.getRepository(ContractorApplicationSchema).insert({
      id: applicationId,
      organizationName: data.name,
      registrationNumber: `DEMO-BY-100${index + 1}`,
      contactPerson: data.contact,
      email: user.email,
      phone: user.phone!,
      passwordHash: user.passwordHash,
      pricePerKg: data.kg,
      pricePer100Km: data.distance,
      routes: routesFromSchedule(rows),
      scheduleRows: rows,
      scheduleFileName: `${key}-schedule.xlsx`,
      scheduleFile: file,
      status: 'approved',
      reviewComment: null,
      reviewedBy: admin.id,
      reviewedAt,
      createdAt: appliedAt,
      updatedAt: reviewedAt,
    });
    const contractor: Contractor = {
      id,
      userId: user.id,
      applicationId,
      organizationName: data.name,
      registrationNumber: `DEMO-BY-100${index + 1}`,
      contactPerson: data.contact,
      phone: user.phone!,
      pricePerKg: data.kg,
      pricePer100Km: data.distance,
      createdAt: reviewedAt,
      updatedAt: reviewedAt,
    };
    await manager.getRepository(ContractorSchema).insert(contractor);
    await manager.getRepository(ContractorRouteSchema).insert(
      routesFromSchedule(rows).map((route, routeIndex) => ({
        id: demoId(`route/${key}/${routeIndex}`),
        contractorId: id,
        ...route,
        createdAt: reviewedAt,
      })),
    );
    await manager.getRepository(RegularFlightTemplateSchema).insert(
      rows.map((row, rowIndex) => ({
        id: demoId(`template/${key}/${rowIndex}`),
        contractorId: id,
        ...row,
        createdAt: reviewedAt,
        updatedAt: reviewedAt,
      })),
    );
    await manager.getRepository(ContractorTariffHistorySchema).insert({
      id: demoId(`tariff-history/${key}`),
      contractorId: id,
      pricePerKg: data.kg,
      pricePer100Km: data.distance,
      effectiveFrom: reviewedAt,
      effectiveTo: null,
      approvedBy: admin.id,
      createdAt: reviewedAt,
    });
    await new ContractorAssignmentService().ensureUpcomingFlights(manager, id);
    carriers.push(contractor);
  }
  return carriers;
}

async function seedPendingApplication(
  manager: EntityManager,
  password: string,
  now: Date,
  admin: User,
  routes: Route[],
  contractor: Contractor,
) {
  const file = await scheduleWorkbook(
    scheduleRows(routes.slice(0, 2), 'Микроавтобус'),
  );
  const rows = await parseScheduleWorkbook(file);
  const createdAt = dateOffset(now, -18);
  const applicationId = demoId('application/pending');
  const organizationName = 'ООО «Городская доставка»';
  await manager.getRepository(ContractorApplicationSchema).insert({
    id: applicationId,
    organizationName,
    registrationNumber: 'DEMO-BY-1004',
    contactPerson: 'Павел Артамонов',
    email: `pending.carrier@${EMAIL_DOMAIN}`,
    phone: demoPhone(604),
    passwordHash: await hashPassword(password),
    pricePerKg: '2.90',
    pricePer100Km: '2.10',
    routes: routesFromSchedule(rows),
    scheduleRows: rows,
    scheduleFileName: 'city-delivery.xlsx',
    scheduleFile: file,
    status: 'pending',
    reviewComment: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt,
    updatedAt: createdAt,
  });
  const tariffRequestId = demoId('tariff-request/pending');
  await manager.getRepository(TariffChangeRequestSchema).insert({
    id: tariffRequestId,
    contractorId: contractor.id,
    proposedPricePerKg: '3.25',
    proposedPricePer100Km: '2.80',
    status: 'pending',
    reviewComment: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt,
    updatedAt: createdAt,
  });
  await manager.getRepository(NotificationSchema).insert([
    {
      recipientUserId: admin.id,
      type: 'contractor_application_submitted',
      title: 'New contractor application',
      message: `${organizationName} submitted an application`,
      payload: { applicationId, organizationName },
      readAt: null,
      createdAt,
    },
    {
      recipientUserId: admin.id,
      type: 'tariff_change_requested',
      title: 'Tariff change requested',
      message: `${contractor.organizationName} proposed new tariffs`,
      payload: {
        tariffRequestId,
        organizationName: contractor.organizationName,
        contractorId: contractor.id,
      },
      readAt: null,
      createdAt,
    },
  ]);
}

async function seedRouteFlights(
  manager: EntityManager,
  now: Date,
  route: Route,
  contractor: Contractor,
  index: number,
) {
  const duration = Math.max(4, Math.ceil(route.distanceKm / 55));
  const departures = {
    scheduled: dateOffset(now, 24 + index * 2),
    in_transit: dateOffset(now, -1.5),
    completed: dateOffset(now, -(48 + index * 30)),
  };
  const flights = {} as Record<keyof typeof departures, ContractorFlight>;
  for (const status of ['scheduled', 'in_transit', 'completed'] as const) {
    const departureAt = departures[status];
    const flight: ContractorFlight = {
      id: demoId(`flight/${route.key}/${status}`),
      contractorId: contractor.id,
      templateId: null,
      flightNumber: `DM-${String(index + 1).padStart(2, '0')}-${status.toUpperCase()}`,
      transportType: CARRIER_DATA[route.carrierIndex]!.transport,
      originCity: route.origin.name,
      destinationCity: route.destination.name,
      departureAt,
      arrivalAt: dateOffset(departureAt, duration),
      distanceKm: route.distanceKm,
      maxWeightGrams: 250_000,
      status,
      createdAt: dateOffset(now, -24 * 45),
      updatedAt:
        status === 'completed' ? dateOffset(departureAt, duration) : now,
    };
    await manager.getRepository(ContractorFlightSchema).insert(flight);
    flights[status] = flight;
  }
  return flights;
}

function historyFor(status: PostalItemStatusCode): PostalItemStatusCode[] {
  const index = DELIVERY_FLOW.findIndex((value) => value === status);
  if (index >= 0) return DELIVERY_FLOW.slice(0, index + 1);
  return status === 'returned'
    ? ['created', 'accepted', 'returned']
    : ['created', status];
}

async function seedItems(
  manager: EntityManager,
  now: Date,
  route: Route,
  contractor: Contractor,
  index: number,
) {
  const flights = await seedRouteFlights(
    manager,
    now,
    route,
    contractor,
    index,
  );
  const types = manager.getRepository(PostalItemTypeSchema);
  const document = await types.findOneByOrFail({ code: 'document' });
  const parcel = await types.findOneByOrFail({ code: 'parcel' });
  for (const [number, status] of DEMO_STATUSES.entries()) {
    const id = demoId(`item/${route.key}/${status}`);
    const trackingNumber = `PS${id.replaceAll('-', '').slice(0, 12).toUpperCase()}`;
    const sender = route.origin.clients[number % route.origin.clients.length]!;
    const recipient =
      route.destination.clients[
        (number + index + 2) % route.destination.clients.length
      ]!;
    const isDocument = (index + number) % 4 === 0;
    const weightGrams = isDocument
      ? 60 + number * 15
      : 700 + ((number * 1_370 + index * 251) % 10_000);
    const flight =
      status === 'in_transit'
        ? flights.in_transit
        : status === 'delivered_to_office' || status === 'issued'
          ? flights.completed
          : flights.scheduled;
    const handoffAt =
      flight.status === 'scheduled'
        ? dateOffset(now, -(index + 1) / 5)
        : dateOffset(flight.departureAt, -2);
    const createdAt = dateOffset(handoffAt, -(24 + number));
    const events = historyFor(status).map((event) => {
      switch (event) {
        case 'created':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: sender.id,
            createdAt,
            comment: 'Postal item created by client',
          };
        case 'accepted':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: route.origin.operator.id,
            createdAt: dateOffset(handoffAt, -10),
            comment: null,
          };
        case 'to_warehouse':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: route.origin.operator.id,
            createdAt: dateOffset(handoffAt, -8),
            comment: null,
          };
        case 'at_warehouse':
          return {
            event,
            officeId: route.origin.warehouse.id,
            actorUserId: route.origin.warehouseOperator.id,
            createdAt: dateOffset(handoffAt, -4),
            comment: null,
          };
        case 'handed_to_contractor':
          return {
            event,
            officeId: route.origin.warehouse.id,
            actorUserId: route.origin.warehouseOperator.id,
            createdAt: handoffAt,
            comment: `Handed to contractor for flight ${flight.flightNumber}`,
          };
        case 'in_transit':
          return {
            event,
            officeId: route.origin.warehouse.id,
            actorUserId: null,
            createdAt: flight.departureAt,
            comment: `Carrier flight ${flight.flightNumber} departed automatically`,
          };
        case 'delivered_to_office':
          return {
            event,
            officeId: route.destination.office.id,
            actorUserId: null,
            createdAt: flight.arrivalAt,
            comment: `Carrier flight ${flight.flightNumber} arrived automatically`,
          };
        case 'issued':
          return {
            event,
            officeId: route.destination.office.id,
            actorUserId: route.destination.operator.id,
            createdAt: dateOffset(flight.arrivalAt, 4),
            comment: null,
          };
        case 'cancelled':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: sender.id,
            createdAt: dateOffset(handoffAt, -1),
            comment: 'Cancelled by sender',
          };
        case 'rejected':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: route.origin.operator.id,
            createdAt: dateOffset(handoffAt, -1),
            comment: 'Повреждена упаковка отправления',
          };
        case 'returned':
          return {
            event,
            officeId: route.origin.office.id,
            actorUserId: route.origin.operator.id,
            createdAt: dateOffset(handoffAt, -1),
            comment: 'Возврат по просьбе отправителя',
          };
      }
    });
    const lastEvent = events.at(-1)!;
    const carrierAcceptedAt =
      events.find((event) => event.event === 'handed_to_contractor')
        ?.createdAt ?? null;
    const carrierStatus: CarrierStatus =
      status === 'handed_to_contractor'
        ? 'accepted'
        : status === 'in_transit'
          ? 'in_transit'
          : status === 'delivered_to_office' || status === 'issued'
            ? 'delivered'
            : status === 'cancelled' ||
                status === 'rejected' ||
                status === 'returned'
              ? 'cancelled'
              : 'awaiting_handover';
    const reward = calculateReward(
      weightGrams,
      route.distanceKm,
      contractor.pricePerKg,
      contractor.pricePer100Km,
    );
    await manager.getRepository(PostalItemSchema).insert({
      id,
      trackingNumber,
      itemTypeId: isDocument ? document.id : parcel.id,
      senderId: sender.id,
      recipientUserId: recipient.id,
      senderFullName: sender.fullName!,
      senderEmail: sender.email,
      senderPhone: sender.phone,
      senderAddress: sender.address,
      recipientFullName: recipient.fullName!,
      recipientEmail: recipient.email,
      recipientPhone: recipient.phone,
      recipientAddress: recipient.address!,
      weightGrams,
      declaredValue: isDocument
        ? '0.00'
        : (25 + number * 12.5 + index * 7).toFixed(2),
      paymentMethod: number % 3 === 0 ? 'cash' : 'card',
      originOfficeId: route.origin.office.id,
      destinationOfficeId: route.destination.office.id,
      warehouseOfficeId: route.origin.warehouse.id,
      currentOfficeId: lastEvent.officeId,
      currentStatusCode: status,
      contractorId: contractor.id,
      contractorFlightId: flight.id,
      carrierStatus,
      carrierReward: reward,
      clientShippingCost: reward,
      estimatedDeliveryAt: flight.arrivalAt,
      carrierAcceptedAt,
      createdAt,
      updatedAt: lastEvent.createdAt,
    });
    await manager.getRepository(PostalItemEventSchema).insert(
      events.map(({ event, ...entry }) => ({
        postalItemId: id,
        statusCode: event,
        ...entry,
      })),
    );
    await manager.getRepository(NotificationSchema).insert({
      recipientUserId: contractor.userId,
      type: 'postal_item_assigned',
      title: 'Postal item assigned',
      message: `Postal item ${trackingNumber} was assigned to flight`,
      payload: { postalItemId: id, flightId: flight.id, trackingNumber },
      readAt: number % 3 === 0 ? null : lastEvent.createdAt,
      createdAt,
    });
    if (carrierStatus === 'in_transit' || carrierStatus === 'delivered') {
      const arrived = carrierStatus === 'delivered';
      await manager.getRepository(NotificationSchema).insert({
        recipientUserId: sender.id,
        type: arrived
          ? 'postal_item_delivered_by_carrier'
          : 'postal_item_in_transit',
        title: arrived ? 'Postal item arrived' : 'Postal item is in transit',
        message: `Postal item ${trackingNumber} ${arrived ? 'arrived at its destination office' : 'departed on flight ' + flight.flightNumber}`,
        payload: { postalItemId: id, flightId: flight.id, trackingNumber },
        readAt: null,
        createdAt: arrived ? flight.arrivalAt : flight.departureAt,
      });
    }
  }
}

async function main() {
  const password =
    process.env.DEMO_SEED_PASSWORD ||
    `Demo-${randomBytes(12).toString('base64url')}`;
  if (password.length < 12 || password.length > 128) {
    throw new Error('DEMO_SEED_PASSWORD must contain 12–128 characters');
  }
  await AppDataSource.initialize();
  await AppDataSource.runMigrations();
  const seeded = await AppDataSource.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(1796500000)');
    if (
      (await manager
        .getRepository(UserSchema)
        .existsBy({ id: demoId('user/admin') })) ||
      (await manager
        .getRepository(PostOfficeSchema)
        .existsBy({ id: demoId('office/minsk/office') }))
    ) {
      return false;
    }
    const now = new Date();
    const admin = await createUser(
      manager,
      password,
      now,
      'admin',
      'admin',
      'Александр Ковалёв',
      demoPhone(1),
    );
    const cities = await seedCities(manager, password, now);
    const routes = routesForCities(cities);
    const carriers = await seedCarriers(manager, password, now, admin, routes);
    await seedPendingApplication(
      manager,
      password,
      now,
      admin,
      routes,
      carriers[0]!,
    );
    for (const [index, route] of routes.entries()) {
      await seedItems(
        manager,
        now,
        route,
        carriers[route.carrierIndex]!,
        index,
      );
    }
    return true;
  });
  if (!seeded) {
    console.log(
      'Demo data is already present. Existing records and passwords were preserved.',
    );
    return;
  }
  console.log(
    'Demo data created: 6 cities, 36 clients, 12 operators, 1 admin, 3 contractors, 1 pending application, 110 postal items, and their flights and tracking histories.',
  );
  console.log(`Demo accounts (shared initial password: ${password}):`);
  console.log(`  Administrator: admin@${EMAIL_DOMAIN}`);
  console.log(`  Client: client01@${EMAIL_DOMAIN}`);
  console.log(`  Operator: operator.minsk@${EMAIL_DOMAIN}`);
  console.log(`  Warehouse operator: warehouse.minsk@${EMAIL_DOMAIN}`);
  console.log(`  Contractor: carrier1@${EMAIL_DOMAIN}`);
}

try {
  await main();
} catch (error: unknown) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
}
