PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'0001_production_baseline.sql','2026-12-11 14:49:43');
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  brand TEXT,
  minimum_stock INTEGER NOT NULL DEFAULT 0 CHECK (minimum_stock >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  store_location TEXT,
  opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(1,'4800047820199','Isopropyl alchohol','pcs','GreenCross',0,1,'Vet Storage',0,'2026-12-11 16:49:09');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(2,'9556001297860','Nescafé 3-1','Packet','Nescafé',4,1,'Pantry',10,'2026-12-14 07:30:09');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(3,'6291107341811','Water small bottle','Pcs','Laraix',20,1,'Pantry',5,'2026-12-14 07:45:59');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(4,'2000003093601','Sugar','Box','Majestic',4,1,'Pantry',6,'2026-12-14 07:46:06');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(5,'80176800','Nutella','Bottle',NULL,4,1,'Pantry',5,'2026-12-14 07:46:13');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(6,'5740900806306','Butter','Box','Lurpak',4,1,'Pantry',6,'2026-12-14 07:46:22');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(7,'8000070035904','Lavazza','packet','Rqssa',3,1,'Pantry',1,'2026-12-14 07:46:28');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(8,'7891000315606','Nescafé Matinal','Bottle','Nescafé',4,1,'Pantry',16,'2026-12-14 07:47:33');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(9,'070177173388','Green tea &mint','Box','Twinings London',4,1,'Pantry',6,'2026-12-14 07:47:41');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(10,'6281007060257','Bread','Packet','Lusine',8,1,'Pantry',8,'2026-12-14 07:47:58');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(11,'070177178017','Lemon ginger','Box','Twinings London',4,1,'Pantry',2,'2026-12-14 07:48:04');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(12,'5063305011183','Yellow tea','Box','Lipton',8,1,'Pantry',4,'2026-12-14 07:48:11');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(13,'8961103600707','karak tae','Bottle','Tapal danedar',1,1,'Pantry',3,'2026-12-14 07:49:56');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(14,'8850124011053. Try again or select the item manually.','Coffee mate','Bottle','Nestle',4,1,'Pantry',10,'2026-12-14 07:54:46');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(15,'7613035120365','Pro-plan puppy','kg','Purina',12,1,'Dog storage',24,'2026-12-14 10:24:13');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(16,'07613035120587','Pro-plan medium adult','kg','Purina',180,1,'Dog storage',486,'2026-12-14 10:25:49');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(17,'hotdog01','Hotdog','Pack',NULL,12,1,'Dog storage',37,'2026-12-14 10:29:50');
INSERT INTO "products" ("id","item_code","item_name","unit","brand","minimum_stock","active","store_location","opening_balance","created_at") VALUES(18,'can01','Can dog food','Pcs',NULL,10,1,'Dog storage',40,'2026-12-14 10:31:09');
CREATE TABLE suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  contact_person TEXT,
  contact_number TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "suppliers" ("id","name","active","contact_person","contact_number","created_at") VALUES(1,'Baqala',1,'Manu Driver','0561526563','2026-12-14 10:53:55');
CREATE TABLE access_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(email)) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL CHECK (length(password_hash) >= 20),
  role TEXT NOT NULL CHECK (role IN ('ADMIN','MEMBER')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(1,'Jim Justin M. Poso','jimjustinmposo@gmail.com','pbkdf2-sha256$100000$dea7d288a35dafde6ba30ee504e8b6f6$e0f48045c0d29079232fd22d0d3780fc4b0e87bfa4330a33a653c609f487a202','ADMIN',1,NULL,'2026-12-11 16:42:47','2026-12-11 16:42:47');
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(2,'Jodel Poso','jodel@adk.com','pbkdf2-sha256$100000$70ae25d91b79bf2b03799fe30891afb0$331e08b251b0b6f2294ff7b4c6c8079c1661071e57573a5534fb787082626198','MEMBER',1,NULL,'2026-12-11 17:57:19','2026-12-11 17:57:19');
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(3,'Navdeep','navdeep@adk.com','pbkdf2-sha256$100000$2b56dcb4ce1a9d82a218d2b66996c5fb$792eab50fbef4fc2cc5b12c6b52fe622ad6ceed22e589dd85393c40a518551c8','MEMBER',1,NULL,'2026-12-14 05:07:52','2026-12-14 05:07:52');
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(4,'Erwin','erwin@adk.com','pbkdf2-sha256$100000$99271ef671e78934d1fae83a3e17d23c$fe97b45a9e049d4d4e7ab174900833e5cd22acc94ccc79d133bc9303c924dffd','MEMBER',1,NULL,'2026-12-14 09:22:00','2026-12-14 09:22:00');
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(5,'Symon','symon@adk.com','pbkdf2-sha256$100000$2a8c40c3d26195bc7f4edcc550148834$7525d64c0f835a0e0f96e2e8f796f27e14d03dc0298635a3084ee71f2616d5f1','MEMBER',1,NULL,'2026-12-14 09:27:53','2026-12-14 09:27:53');
INSERT INTO "access_accounts" ("id","display_name","email","password_hash","role","active","archived_at","created_at","updated_at") VALUES(6,'Arnold','arnold@adk.com','pbkdf2-sha256$100000$16ae7801770afd1c9d824e23620d8c1b$1414ad1038e4f4f22787a672f8356e6ce208c5ea6fecff8a9a1fe31467b9ccaa','MEMBER',1,NULL,'2026-12-14 09:30:00','2026-12-14 09:30:00');
CREATE TABLE bootstrap_state (
  id INTEGER PRIMARY KEY CHECK (id=1),
  completed_at TEXT,
  completed_by INTEGER REFERENCES access_accounts(id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "bootstrap_state" ("id","completed_at","completed_by") VALUES(1,NULL,NULL);
CREATE TABLE access_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash)=64),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL CHECK (julianday(expires_at) IS NOT NULL),
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT CHECK (revoked_at IS NULL OR julianday(revoked_at) IS NOT NULL)
) STRICT;
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(1,1,'94f94ebbb01dd7f794e943c08e6d0d7af1b02913d0d9ba201136b2696a07a1aa','2026-12-11 16:42:47','2026-12-12 00:42:47','2026-12-11 16:42:47','2026-12-11 16:44:36');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(2,1,'06345e776e86d34c2e0fadf33596b1ad0e97208965c623b3991f9c200d9e0758','2026-12-11 16:44:41','2026-12-12 00:44:41','2026-12-11 16:44:41','2026-12-11 16:45:13');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(3,1,'c3f24f661ae76bc5225f9c1853a11cbcb7d2e81367427b825781c0a960754e86','2026-12-11 16:45:16','2026-12-12 00:45:16','2026-12-11 16:45:16',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(4,1,'37ad2aaaae31ad1e578e117f6f8fb9642509a269c9f29313f68c1ffc54ac6377','2026-12-11 16:47:16','2026-12-12 00:47:16','2026-12-11 16:47:16',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(5,1,'58216d722f3db68608bcb5e0aa622933f45a948e9ec8a77542bc5895e1f160f6','2026-12-11 18:03:06','2026-12-12 02:03:06','2026-12-11 18:03:06','2026-12-11 18:04:19');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(6,2,'2f46c706b8de69d41afb7a177951c61e6c0e73ce02ecb034343283c996d101ab','2026-12-11 18:04:38','2026-12-12 02:04:38','2026-12-11 18:04:38','2026-12-11 18:30:25');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(7,1,'4aed758447a5ddb2bf133cee37168d88eb11db218a3c784c3c829bd34a828ee7','2026-12-11 18:30:28','2026-12-12 02:30:28','2026-12-11 18:30:28',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(8,1,'ea37c1192606aebdccfa853ea1cfc932a6a3d8b95017c28ef8989b25324d11a0','2026-12-12 06:33:18','2026-12-12 14:33:18','2026-12-12 06:33:18',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(9,1,'16c617533fab8815341d0ed763e4f88ab5d5a0cb57ee7534262b43570f836e0b','2026-12-13 04:25:17','2026-12-13 12:25:17','2026-12-13 04:25:17',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(10,1,'ec073811e3b22b41af83638c21aa77f3e4f044f32dee3a4e6fdd9deb2553b6c3','2026-12-14 04:07:52','2026-12-14 12:07:52','2026-12-14 04:07:52','2026-12-14 04:45:39');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(11,1,'07768105980e7d63c3a3a2f709266edf20b8d4dffe73a8ae35bd3a99abde141d','2026-12-14 04:14:18','2026-12-14 12:14:18','2026-12-14 04:14:18','2026-12-14 04:22:35');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(12,1,'3c2196884233dc56aea8383cb4eb2656ee0c1da3c5fd5920187fa5ffb43c5872','2026-12-14 04:22:41','2026-12-14 12:22:41','2026-12-14 04:22:41',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(13,1,'48ef5bef0bfcfa7b5d99f4b5c3bfbf64982868913e6062681ba0785e34115c0e','2026-12-14 04:45:45','2026-12-14 12:45:45','2026-12-14 04:45:45','2026-12-14 04:45:56');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(14,1,'ee1e361d33e71f48851be6feca3b4aaa2d781c199b224f8b48c27ac26ccef4af','2026-12-14 04:57:22','2026-12-14 12:57:22','2026-12-14 04:57:22','2026-12-14 04:57:32');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(15,2,'546e332cd8cafe928c15c615d7f4bdb4ed37799e4d15e90d6306e927bcde6f17','2026-12-14 04:57:44','2026-12-14 12:57:44','2026-12-14 04:57:44','2026-12-14 07:29:55');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(16,2,'51a2e96688fa3ef2e72b6452e7ba296348ee4a7f66a60e7c3f4e97e5cf7ee5a1','2026-12-14 06:05:53','2026-12-14 14:05:53','2026-12-14 06:05:53',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(17,3,'c583c438088b92ea63c4c4c6261dc3cedd461a21156a985a4e17b111d89d2c93','2026-12-14 06:16:14','2026-12-14 14:16:14','2026-12-14 06:16:14',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(18,1,'ef478f2a8e5810c89ec698cf81477e108a3f1283f5f8917fe2d3243569bfe2fc','2026-12-14 07:29:57','2026-12-14 15:29:57','2026-12-14 07:29:57',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(19,1,'e291ff108848e2d3080942747ab864ca61b084404866eae37c714b96cbbc55d6','2026-12-14 09:23:20','2026-12-14 17:23:20','2026-12-14 09:23:20','2026-12-14 10:50:40');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(20,6,'9bfba40f3cda391976a73066a48bc64acdba821129cf06d637d4ab5fcb7b3a63','2026-12-14 10:21:12','2026-12-14 18:21:12','2026-12-14 10:21:12',NULL);
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(21,2,'e67b30d09fcca4505a05d5157c09dc363eaff4633b829b6664d1f0933e153eac','2026-12-14 10:50:48','2026-12-14 18:50:48','2026-12-14 10:50:48','2026-12-14 11:21:13');
INSERT INTO "access_sessions" ("id","account_id","token_hash","created_at","expires_at","last_seen_at","revoked_at") VALUES(22,1,'a187391831465fff49b39fe4977a3ec4d4edf137ec556ba2331fa7493244cb63','2026-12-14 11:21:20','2026-12-14 19:21:20','2026-12-14 11:21:20',NULL);
CREATE TABLE batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stockroom_batch_id TEXT NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE RESTRICT,
  supplier_batch_number TEXT,
  expiry_date TEXT CHECK (expiry_date IS NULL OR date(expiry_date) IS NOT NULL),
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand>=0),
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(1,'OB-20261214-11DDA9C5',2,NULL,'OPENING BALANCE',NULL,10,'2026-12-14 07:30:09');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(2,'OB-20261214-7039DDC1',3,NULL,'OPENING BALANCE',NULL,5,'2026-12-14 07:45:59');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(3,'OB-20261214-72ADE936',4,NULL,'OPENING BALANCE',NULL,6,'2026-12-14 07:46:06');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(4,'OB-20261214-6B8BB5C2',5,NULL,'OPENING BALANCE',NULL,5,'2026-12-14 07:46:13');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(5,'OB-20261214-E545076B',6,NULL,'OPENING BALANCE',NULL,6,'2026-12-14 07:46:22');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(6,'OB-20261214-8F3B7164',7,NULL,'OPENING BALANCE',NULL,1,'2026-12-14 07:46:28');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(7,'OB-20261214-FEC691E1',8,NULL,'OPENING BALANCE',NULL,16,'2026-12-14 07:47:33');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(8,'OB-20261214-38CF387B',9,NULL,'OPENING BALANCE',NULL,6,'2026-12-14 07:47:41');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(9,'OB-20261214-6A554A29',10,NULL,'OPENING BALANCE',NULL,8,'2026-12-14 07:47:58');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(10,'OB-20261214-649F8E1E',11,NULL,'OPENING BALANCE',NULL,2,'2026-12-14 07:48:04');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(11,'OB-20261214-97733D0D',12,NULL,'OPENING BALANCE',NULL,4,'2026-12-14 07:48:11');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(12,'OB-20261214-8AF47EF7',13,NULL,'OPENING BALANCE',NULL,3,'2026-12-14 07:49:56');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(13,'OB-20261214-37DB9078',14,NULL,'OPENING BALANCE',NULL,10,'2026-12-14 07:54:46');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(14,'OB-20261214-7C47E6C2',15,NULL,'OPENING BALANCE',NULL,24,'2026-12-14 10:24:13');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(15,'OB-20261214-8E4BB7CE',16,NULL,'OPENING BALANCE',NULL,486,'2026-12-14 10:25:49');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(16,'OB-20261214-C3A043D2',17,NULL,'OPENING BALANCE',NULL,37,'2026-12-14 10:29:50');
INSERT INTO "batches" ("id","stockroom_batch_id","product_id","supplier_id","supplier_batch_number","expiry_date","quantity_on_hand","received_at") VALUES(17,'OB-20261214-4EB280B0',18,NULL,'OPENING BALANCE',NULL,40,'2026-12-14 10:31:09');
CREATE TABLE stock_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('RECEIPT','ISSUE','REVERSAL','DISPOSAL')),
  reference_number TEXT,
  counterparty TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  remarks TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  corrects_transaction_id INTEGER REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((transaction_type='REVERSAL' AND corrects_transaction_id IS NOT NULL) OR (transaction_type<>'REVERSAL' AND corrects_transaction_id IS NULL))
) STRICT;
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(1,'RECEIPT','OPENING:9556001297860','Pantry','Jim Justin M. Poso','Opening balance for 9556001297860','approval:1:1',NULL,'2026-12-14 07:30:09');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(2,'RECEIPT','OPENING:6291107341811','Pantry','Jim Justin M. Poso','Opening balance for 6291107341811','approval:17:1',NULL,'2026-12-14 07:45:59');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(3,'RECEIPT','OPENING:2000003093601','Pantry','Jim Justin M. Poso','Opening balance for 2000003093601','approval:15:1',NULL,'2026-12-14 07:46:06');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(4,'RECEIPT','OPENING:80176800','Pantry','Jim Justin M. Poso','Opening balance for 80176800','approval:14:1',NULL,'2026-12-14 07:46:13');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(5,'RECEIPT','OPENING:5740900806306','Pantry','Jim Justin M. Poso','Opening balance for 5740900806306','approval:12:1',NULL,'2026-12-14 07:46:22');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(6,'RECEIPT','OPENING:8000070035904','Pantry','Jim Justin M. Poso','Opening balance for 8000070035904','approval:2:1',NULL,'2026-12-14 07:46:28');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(7,'RECEIPT','OPENING:7891000315606','Pantry','Jim Justin M. Poso','Opening balance for 7891000315606','approval:3:1',NULL,'2026-12-14 07:47:33');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(8,'RECEIPT','OPENING:070177173388','Pantry','Jim Justin M. Poso','Opening balance for 070177173388','approval:5:1',NULL,'2026-12-14 07:47:41');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(9,'RECEIPT','OPENING:6281007060257','Pantry','Jim Justin M. Poso','Opening balance for 6281007060257','approval:10:1',NULL,'2026-12-14 07:47:58');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(10,'RECEIPT','OPENING:070177178017','Pantry','Jim Justin M. Poso','Opening balance for 070177178017','approval:9:1',NULL,'2026-12-14 07:48:04');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(11,'RECEIPT','OPENING:5063305011183','Pantry','Jim Justin M. Poso','Opening balance for 5063305011183','approval:7:1',NULL,'2026-12-14 07:48:11');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(12,'RECEIPT','OPENING:8961103600707','Pantry','Jim Justin M. Poso','Opening balance for 8961103600707','144e54fe-d6ec-46b9-823d-3475ac8362bc',NULL,'2026-12-14T07:49:56.629Z');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(13,'RECEIPT','OPENING:8850124011053. Try again or select the item manually.','Pantry','Jim Justin M. Poso','Opening balance for 8850124011053. Try again or select the item manually.','approval:18:1',NULL,'2026-12-14 07:54:46');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(14,'RECEIPT','OPENING:7613035120365','Dog storage','Jim Justin M. Poso','Opening balance for 7613035120365','3349123d-94dd-4731-a704-fe957db515e5',NULL,'2026-12-14T10:24:13.282Z');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(15,'RECEIPT','OPENING:07613035120587','Dog storage','Jim Justin M. Poso','Opening balance for 07613035120587','6accfeea-ec6c-4821-92bf-ac5adf20a6bf',NULL,'2026-12-14T10:25:49.221Z');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(16,'RECEIPT','OPENING:hotdog01','Dog storage','Jim Justin M. Poso','Opening balance for hotdog01','e8557c9b-be09-4904-a2da-43f6b8eb07e8',NULL,'2026-12-14T10:29:49.919Z');
INSERT INTO "stock_transactions" ("id","transaction_type","reference_number","counterparty","recorded_by","remarks","idempotency_key","corrects_transaction_id","created_at") VALUES(17,'RECEIPT','OPENING:can01','Dog storage','Jim Justin M. Poso','Opening balance for can01','41cfe445-705c-45c0-a715-7f6fecf6514a',NULL,'2026-12-14T10:31:09.661Z');
CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('RECEIVED','ISSUED','REVERSAL_IN','REVERSAL_OUT','DISPOSAL')),
  quantity INTEGER NOT NULL CHECK (quantity>0),
  movement_date TEXT NOT NULL,
  item_balance INTEGER NOT NULL CHECK (item_balance>=0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(1,1,2,1,'RECEIVED',10,'2026-12-14',10,'2026-12-14 07:30:09');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(2,2,3,2,'RECEIVED',5,'2026-12-14',5,'2026-12-14 07:45:59');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(3,3,4,3,'RECEIVED',6,'2026-12-14',6,'2026-12-14 07:46:06');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(4,4,5,4,'RECEIVED',5,'2026-12-14',5,'2026-12-14 07:46:13');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(5,5,6,5,'RECEIVED',6,'2026-12-14',6,'2026-12-14 07:46:22');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(6,6,7,6,'RECEIVED',1,'2026-12-14',1,'2026-12-14 07:46:28');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(7,7,8,7,'RECEIVED',16,'2026-12-14',16,'2026-12-14 07:47:33');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(8,8,9,8,'RECEIVED',6,'2026-12-14',6,'2026-12-14 07:47:41');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(9,9,10,9,'RECEIVED',8,'2026-12-14',8,'2026-12-14 07:47:58');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(10,10,11,10,'RECEIVED',2,'2026-12-14',2,'2026-12-14 07:48:04');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(11,11,12,11,'RECEIVED',4,'2026-12-14',4,'2026-12-14 07:48:11');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(12,12,13,12,'RECEIVED',3,'2026-12-14',3,'2026-12-14T07:49:56.629Z');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(13,13,14,13,'RECEIVED',10,'2026-12-14',10,'2026-12-14 07:54:46');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(14,14,15,14,'RECEIVED',24,'2026-12-14',24,'2026-12-14T10:24:13.282Z');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(15,15,16,15,'RECEIVED',486,'2026-12-14',486,'2026-12-14T10:25:49.221Z');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(16,16,17,16,'RECEIVED',37,'2026-12-14',37,'2026-12-14T10:29:49.919Z');
INSERT INTO "stock_movements" ("id","transaction_id","product_id","batch_id","movement_type","quantity","movement_date","item_balance","created_at") VALUES(17,17,18,17,'RECEIVED',40,'2026-12-14',40,'2026-12-14T10:31:09.661Z');
CREATE TABLE inventory_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('ITEM','SUPPLIER','RECEIPT','ISSUE','CORRECTION')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','DECLINED')),
  current_revision INTEGER NOT NULL DEFAULT 1 CHECK (current_revision>=1),
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(trim(idempotency_key)) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT,
  CHECK ((status='PENDING' AND decided_at IS NULL) OR (status IN ('APPROVED','DECLINED') AND decided_at IS NOT NULL))
) STRICT;
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(1,3,'ITEM','APPROVED',1,'f538aa7b-6ca2-4374-b37a-9f7c75563bcf','2026-12-14 07:29:25','2026-12-14T07:30:09.028Z','2026-12-14T07:30:09.028Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(2,3,'ITEM','APPROVED',1,'244419c0-5cd3-4eb5-a807-a645f488a323','2026-12-14 07:32:19','2026-12-14T07:46:28.388Z','2026-12-14T07:46:28.388Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(3,3,'ITEM','APPROVED',1,'6693ba3d-5ba2-4cc5-9348-b3cd5fecc68e','2026-12-14 07:33:48','2026-12-14T07:47:32.973Z','2026-12-14T07:47:32.973Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(4,3,'ITEM','DECLINED',1,'018d255c-c71b-4c60-bfd8-be54fd8516b6','2026-12-14 07:33:49','2026-12-14T08:22:51.738Z','2026-12-14T08:22:51.738Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(5,3,'ITEM','APPROVED',1,'901c28ba-e308-4f0d-b999-14d189b5311d','2026-12-14 07:35:21','2026-12-14T07:47:41.568Z','2026-12-14T07:47:41.568Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(6,3,'ITEM','DECLINED',1,'c58cecee-1b58-499f-a504-fdc0baa2fa65','2026-12-14 07:37:38','2026-12-14T08:23:18.209Z','2026-12-14T08:23:18.209Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(7,3,'ITEM','APPROVED',1,'55bc9497-4f73-4e83-b64c-cdc3cda8bbb7','2026-12-14 07:37:40','2026-12-14T07:48:11.240Z','2026-12-14T07:48:11.240Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(8,3,'ITEM','DECLINED',1,'85b231ed-b663-4a9f-97a1-966c24a01f33','2026-12-14 07:38:58','2026-12-14T08:23:08.769Z','2026-12-14T08:23:08.769Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(9,3,'ITEM','APPROVED',1,'278c5256-88b1-490f-ba68-73d4c1453775','2026-12-14 07:38:59','2026-12-14T07:48:03.913Z','2026-12-14T07:48:03.913Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(10,3,'ITEM','APPROVED',1,'73801b3e-a198-43ab-9242-703b4d2a558a','2026-12-14 07:40:16','2026-12-14T07:47:58.553Z','2026-12-14T07:47:58.553Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(11,3,'ITEM','DECLINED',1,'7b2e1a84-b2a3-4401-82a8-eb2870928ab3','2026-12-14 07:41:30','2026-12-14T08:23:12.820Z','2026-12-14T08:23:12.820Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(12,3,'ITEM','APPROVED',1,'cf04f3a4-0b1b-481c-aeaf-ca2ec0a494b4','2026-12-14 07:41:32','2026-12-14T07:46:22.698Z','2026-12-14T07:46:22.698Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(13,3,'ITEM','DECLINED',1,'e2dd82e8-9aae-4b2c-b190-cfc64e007e6d','2026-12-14 07:42:40','2026-12-14T08:23:03.825Z','2026-12-14T08:23:03.825Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(14,3,'ITEM','APPROVED',1,'7100bf6e-a72e-46a0-bac9-5fe058165124','2026-12-14 07:42:41','2026-12-14T07:46:13.280Z','2026-12-14T07:46:13.280Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(15,3,'ITEM','APPROVED',1,'46a3aad2-5c94-4e16-80ca-cacd9645c630','2026-12-14 07:43:46','2026-12-14T07:46:06.251Z','2026-12-14T07:46:06.251Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(16,3,'ITEM','DECLINED',1,'33d1a546-be75-441f-9fd5-c1bcbde0568d','2026-12-14 07:45:32','2026-12-14T08:22:56.475Z','2026-12-14T08:22:56.475Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(17,3,'ITEM','APPROVED',1,'80dee1c8-9285-4b9a-b2da-269f35bff432','2026-12-14 07:45:33','2026-12-14T07:45:59.473Z','2026-12-14T07:45:59.473Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(18,3,'ITEM','APPROVED',1,'4a179619-a594-4bf0-b1bd-f72eea3b8ad5','2026-12-14 07:54:31','2026-12-14T07:54:46.160Z','2026-12-14T07:54:46.160Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(19,2,'SUPPLIER','APPROVED',1,'64ac574a-1b89-40f7-a66a-399f78083d54','2026-12-14 10:53:41','2026-12-14T10:53:55.910Z','2026-12-14T10:53:55.910Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(20,2,'ISSUE','DECLINED',1,'3d32e349-b2ba-403d-8649-7731728551c3','2026-12-14 10:56:03','2026-12-14T10:57:56.895Z','2026-12-14T10:57:56.895Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(21,2,'ISSUE','DECLINED',1,'3a87550b-a25c-4d01-88c8-7df2813aa978','2026-12-14 10:56:40','2026-12-14T10:57:53.613Z','2026-12-14T10:57:53.613Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(22,2,'ISSUE','DECLINED',1,'46c653ce-c756-4555-b9d9-2ab57a59c381','2026-12-14 10:56:55','2026-12-14T10:57:50.062Z','2026-12-14T10:57:50.062Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(23,2,'ISSUE','DECLINED',1,'f820a8e2-0063-4b7a-8683-25a8b8ef4b5f','2026-12-14 10:56:55','2026-12-14T10:57:46.113Z','2026-12-14T10:57:46.113Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(24,2,'ISSUE','DECLINED',1,'644af774-7869-408b-9a09-883faa785182','2026-12-14 10:56:55','2026-12-14T10:57:42.824Z','2026-12-14T10:57:42.824Z');
INSERT INTO "inventory_requests" ("id","requester_id","request_type","status","current_revision","idempotency_key","created_at","updated_at","decided_at") VALUES(25,2,'ISSUE','DECLINED',1,'0f0118b0-e669-4ead-b5a3-17c4eb70cb5d','2026-12-14 10:56:56','2026-12-14T10:57:38.903Z','2026-12-14T10:57:38.903Z');
CREATE TABLE inventory_request_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES inventory_requests(id) ON DELETE RESTRICT,
  revision_number INTEGER NOT NULL CHECK (revision_number>=1),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  idempotency_key TEXT,
  UNIQUE(request_id,revision_number)
) STRICT;
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(1,1,1,'{"code":"9556001297860","name":"Nescafé 3-1","unit":"Packet","brand":"Nescafé","minimum":4,"storeLocation":"Pantry","openingBalance":10}','2026-12-14 07:29:25',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(2,2,1,'{"code":"8000070035904","name":"Lavazza","unit":"packet","brand":"Rqssa","minimum":3,"storeLocation":"Pantry","openingBalance":1}','2026-12-14 07:32:19',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(3,3,1,'{"code":"7891000315606","name":"Nescafé Matinal","unit":"Bottle","brand":"Nescafé","minimum":4,"storeLocation":"Pantry","openingBalance":16}','2026-12-14 07:33:48',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(4,4,1,'{"code":"7891000315606","name":"Nescafé Matinal","unit":"Bottle","brand":"Nescafé","minimum":4,"storeLocation":"Pantry","openingBalance":16}','2026-12-14 07:33:49',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(5,5,1,'{"code":"070177173388","name":"Green tea &mint","unit":"Box","brand":"Twinings London","minimum":4,"storeLocation":"Pantry","openingBalance":6}','2026-12-14 07:35:21',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(6,6,1,'{"code":"5063305011183","name":"Yellow tea","unit":"Box","brand":"Lipton","minimum":8,"storeLocation":"Pantry","openingBalance":4}','2026-12-14 07:37:38',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(7,7,1,'{"code":"5063305011183","name":"Yellow tea","unit":"Box","brand":"Lipton","minimum":8,"storeLocation":"Pantry","openingBalance":4}','2026-12-14 07:37:40',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(8,8,1,'{"code":"070177178017","name":"Lemon ginger","unit":"Box","brand":"Twinings London","minimum":4,"storeLocation":"Pantry","openingBalance":2}','2026-12-14 07:38:58',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(9,9,1,'{"code":"070177178017","name":"Lemon ginger","unit":"Box","brand":"Twinings London","minimum":4,"storeLocation":"Pantry","openingBalance":2}','2026-12-14 07:38:59',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(10,10,1,'{"code":"6281007060257","name":"Bread","unit":"Packet","brand":"Lusine","minimum":8,"storeLocation":"Pantry","openingBalance":8}','2026-12-14 07:40:16',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(11,11,1,'{"code":"5740900806306","name":"Butter","unit":"Box","brand":"Lurpak","minimum":4,"storeLocation":"Pantry","openingBalance":6}','2026-12-14 07:41:30',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(12,12,1,'{"code":"5740900806306","name":"Butter","unit":"Box","brand":"Lurpak","minimum":4,"storeLocation":"Pantry","openingBalance":6}','2026-12-14 07:41:32',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(13,13,1,'{"code":"80176800","name":"Nutella","unit":"Bottle","brand":"","minimum":4,"storeLocation":"Pantry","openingBalance":5}','2026-12-14 07:42:40',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(14,14,1,'{"code":"80176800","name":"Nutella","unit":"Bottle","brand":"","minimum":4,"storeLocation":"Pantry","openingBalance":5}','2026-12-14 07:42:41',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(15,15,1,'{"code":"2000003093601","name":"Sugar","unit":"Box","brand":"Majestic","minimum":4,"storeLocation":"Pantry","openingBalance":6}','2026-12-14 07:43:46',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(16,16,1,'{"code":"6291107341811","name":"Water small bottle","unit":"Pcs","brand":"Laraix","minimum":20,"storeLocation":"Pantry","openingBalance":5}','2026-12-14 07:45:32',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(17,17,1,'{"code":"6291107341811","name":"Water small bottle","unit":"Pcs","brand":"Laraix","minimum":20,"storeLocation":"Pantry","openingBalance":5}','2026-12-14 07:45:33',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(18,18,1,'{"code":"8850124011053. Try again or select the item manually.","name":"Coffee mate","unit":"Bottle","brand":"Nestle","minimum":4,"storeLocation":"Pantry","openingBalance":10}','2026-12-14 07:54:31',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(19,19,1,'{"name":"Baqala","contactPerson":"Manu Driver","contactNumber":"0561526563"}','2026-12-14 10:53:41',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(20,20,1,'{"items":[{"productId":10,"quantity":3},{"productId":6,"quantity":1}],"party":"Staff","reference":""}','2026-12-14 10:56:03',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(21,21,1,'{"items":[{"productId":14,"quantity":1}],"party":"Staff","reference":""}','2026-12-14 10:56:40',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(22,22,1,'{"items":[{"productId":2,"quantity":9}],"party":"Staff","reference":""}','2026-12-14 10:56:55',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(23,23,1,'{"items":[{"productId":2,"quantity":9}],"party":"Staff","reference":""}','2026-12-14 10:56:55',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(24,24,1,'{"items":[{"productId":2,"quantity":9}],"party":"Staff","reference":""}','2026-12-14 10:56:55',NULL);
INSERT INTO "inventory_request_revisions" ("id","request_id","revision_number","payload_json","submitted_at","idempotency_key") VALUES(25,25,1,'{"items":[{"productId":2,"quantity":9}],"party":"Staff","reference":""}','2026-12-14 10:56:56',NULL);
CREATE TABLE inventory_request_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  revision_number INTEGER NOT NULL,
  admin_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE','DECLINE')),
  note TEXT CHECK (note IS NULL OR length(note)<=2000),
  self_approved INTEGER NOT NULL DEFAULT 0 CHECK (self_approved IN (0,1)),
  decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(request_id,revision_number) REFERENCES inventory_request_revisions(request_id,revision_number) ON DELETE RESTRICT,
  UNIQUE(request_id,revision_number),
  CHECK (decision<>'DECLINE' OR length(trim(note))>=5)
) STRICT;
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(1,1,1,1,'APPROVE',NULL,0,'2026-12-14T07:30:09.028Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(2,17,1,1,'APPROVE',NULL,0,'2026-12-14T07:45:59.473Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(3,15,1,1,'APPROVE',NULL,0,'2026-12-14T07:46:06.251Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(4,14,1,1,'APPROVE',NULL,0,'2026-12-14T07:46:13.280Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(5,12,1,1,'APPROVE',NULL,0,'2026-12-14T07:46:22.698Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(6,2,1,1,'APPROVE',NULL,0,'2026-12-14T07:46:28.388Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(7,3,1,1,'APPROVE',NULL,0,'2026-12-14T07:47:32.973Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(8,5,1,1,'APPROVE',NULL,0,'2026-12-14T07:47:41.568Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(9,10,1,1,'APPROVE',NULL,0,'2026-12-14T07:47:58.553Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(10,9,1,1,'APPROVE',NULL,0,'2026-12-14T07:48:03.913Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(11,7,1,1,'APPROVE',NULL,0,'2026-12-14T07:48:11.240Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(12,18,1,1,'APPROVE',NULL,0,'2026-12-14T07:54:46.160Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(13,4,1,1,'DECLINE',NULL,0,'2026-12-14T08:22:51.738Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(14,16,1,1,'DECLINE',NULL,0,'2026-12-14T08:22:56.475Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(15,13,1,1,'DECLINE',NULL,0,'2026-12-14T08:23:03.825Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(16,8,1,1,'DECLINE',NULL,0,'2026-12-14T08:23:08.769Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(17,11,1,1,'DECLINE',NULL,0,'2026-12-14T08:23:12.820Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(18,6,1,1,'DECLINE',NULL,0,'2026-12-14T08:23:18.209Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(19,19,1,1,'APPROVE',NULL,0,'2026-12-14T10:53:55.910Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(20,25,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:38.903Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(21,24,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:42.824Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(22,23,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:46.113Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(23,22,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:50.062Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(24,21,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:53.613Z');
INSERT INTO "inventory_request_decisions" ("id","request_id","revision_number","admin_id","decision","note","self_approved","decided_at") VALUES(25,20,1,1,'DECLINE',NULL,0,'2026-12-14T10:57:56.895Z');
CREATE TABLE disposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES stock_transactions(id) ON DELETE RESTRICT,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  stockroom_batch_id TEXT NOT NULL,
  quantity_disposed INTEGER NOT NULL CHECK (quantity_disposed>0),
  reason TEXT NOT NULL CHECK (reason IN ('EXPIRED','Expired','Damaged','Contaminated','Returned to Supplier','Other')),
  notes TEXT CHECK (notes IS NULL OR length(notes)<=2000),
  disposal_date TEXT NOT NULL CHECK (date(disposal_date) IS NOT NULL),
  disposed_by_id INTEGER NOT NULL REFERENCES access_accounts(id) ON DELETE RESTRICT,
  disposed_by TEXT NOT NULL,
  disposed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER REFERENCES access_accounts(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (length(event_type) BETWEEN 1 AND 80),
  target_type TEXT NOT NULL CHECK (length(target_type) BETWEEN 1 AND 80),
  target_id INTEGER,
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(1,1,'Jim Justin M. Poso','MEMBER_CREATED','MEMBER',2,'Created Member account for Jodel Poso.','2026-12-11 17:57:19');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(2,1,'Jim Justin M. Poso','MEMBER_CREATED','MEMBER',3,'Created Member account for Navdeep.','2026-12-14 05:07:52');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(3,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',1,'approved item request #1.','2026-12-14T07:30:09.028Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(4,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',17,'approved item request #17.','2026-12-14T07:45:59.473Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(5,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',15,'approved item request #15.','2026-12-14T07:46:06.251Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(6,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',14,'approved item request #14.','2026-12-14T07:46:13.280Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(7,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',12,'approved item request #12.','2026-12-14T07:46:22.698Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(8,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',2,'approved item request #2.','2026-12-14T07:46:28.388Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(9,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',3,'approved item request #3.','2026-12-14T07:47:32.973Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(10,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',5,'approved item request #5.','2026-12-14T07:47:41.568Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(11,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',10,'approved item request #10.','2026-12-14T07:47:58.553Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(12,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',9,'approved item request #9.','2026-12-14T07:48:03.913Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(13,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',7,'approved item request #7.','2026-12-14T07:48:11.240Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(14,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',18,'approved item request #18.','2026-12-14T07:54:46.160Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(15,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',4,'declined item request #4.','2026-12-14T08:22:51.738Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(16,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',16,'declined item request #16.','2026-12-14T08:22:56.475Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(17,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',13,'declined item request #13.','2026-12-14T08:23:03.825Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(18,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',8,'declined item request #8.','2026-12-14T08:23:08.769Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(19,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',11,'declined item request #11.','2026-12-14T08:23:12.820Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(20,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',6,'declined item request #6.','2026-12-14T08:23:18.209Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(21,1,'Jim Justin M. Poso','MEMBER_CREATED','MEMBER',4,'Created Member account for Erwin.','2026-12-14 09:22:00');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(22,1,'Jim Justin M. Poso','MEMBER_CREATED','MEMBER',5,'Created Member account for Symon.','2026-12-14 09:27:53');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(23,1,'Jim Justin M. Poso','MEMBER_CREATED','MEMBER',6,'Created Member account for Arnold.','2026-12-14 09:30:00');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(24,1,'Jim Justin M. Poso','REQUEST_APPROVED','REQUEST',19,'approved supplier request #19.','2026-12-14T10:53:55.910Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(25,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',25,'declined issue request #25.','2026-12-14T10:57:38.903Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(26,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',24,'declined issue request #24.','2026-12-14T10:57:42.824Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(27,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',23,'declined issue request #23.','2026-12-14T10:57:46.113Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(28,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',22,'declined issue request #22.','2026-12-14T10:57:50.062Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(29,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',21,'declined issue request #21.','2026-12-14T10:57:53.613Z');
INSERT INTO "audit_events" ("id","actor_id","actor_name","event_type","target_type","target_id","summary","created_at") VALUES(30,1,'Jim Justin M. Poso','REQUEST_DECLINED','REQUEST',20,'declined issue request #20.','2026-12-14T10:57:56.895Z');
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('access_accounts',6);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('access_sessions',22);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('products',18);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('audit_events',30);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('inventory_requests',25);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('inventory_request_revisions',25);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('batches',17);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stock_transactions',17);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stock_movements',17);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('inventory_request_decisions',25);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('suppliers',1);
CREATE INDEX idx_sessions_account_expiry ON access_sessions(account_id,expires_at);
CREATE INDEX idx_batches_product_expiry ON batches(product_id,expiry_date,id);
CREATE INDEX idx_movements_date ON stock_movements(movement_date,id);
CREATE INDEX idx_movements_product_date ON stock_movements(product_id,movement_date,id);
CREATE INDEX idx_movements_batch_date ON stock_movements(batch_id,movement_date,id);
CREATE INDEX idx_requests_status_created ON inventory_requests(status,created_at,id);
CREATE INDEX idx_requests_status_id ON inventory_requests(status,id DESC);
CREATE INDEX idx_requests_requester_created ON inventory_requests(requester_id,created_at,id);
CREATE INDEX idx_revisions_request_revision ON inventory_request_revisions(request_id,revision_number DESC);
CREATE UNIQUE INDEX idx_revision_idempotency ON inventory_request_revisions(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX idx_decisions_admin_date ON inventory_request_decisions(admin_id,decided_at);
CREATE INDEX idx_disposals_batch ON disposals(batch_id,id DESC);
CREATE INDEX idx_disposals_date ON disposals(disposed_at DESC,id DESC);
CREATE INDEX idx_audit_created ON audit_events(created_at DESC,id DESC);
CREATE INDEX idx_audit_actor ON audit_events(actor_id,created_at DESC,id DESC);
CREATE TRIGGER validate_movement BEFORE INSERT ON stock_movements BEGIN
  SELECT CASE WHEN NEW.movement_type IN ('ISSUED','REVERSAL_OUT','DISPOSAL') AND COALESCE((SELECT quantity_on_hand FROM batches WHERE id=NEW.batch_id),0)<NEW.quantity THEN RAISE(ABORT,'insufficient batch stock') END;
END;
CREATE TRIGGER prevent_movement_update BEFORE UPDATE ON stock_movements BEGIN SELECT RAISE(ABORT,'stock movements are immutable'); END;
CREATE TRIGGER prevent_movement_delete BEFORE DELETE ON stock_movements BEGIN SELECT RAISE(ABORT,'stock movements are immutable'); END;
CREATE TRIGGER prevent_revision_update BEFORE UPDATE ON inventory_request_revisions BEGIN SELECT RAISE(ABORT,'request revisions are immutable'); END;
CREATE TRIGGER prevent_revision_delete BEFORE DELETE ON inventory_request_revisions BEGIN SELECT RAISE(ABORT,'request revisions are immutable'); END;
CREATE TRIGGER prevent_decision_update BEFORE UPDATE ON inventory_request_decisions BEGIN SELECT RAISE(ABORT,'request decisions are immutable'); END;
CREATE TRIGGER prevent_decision_delete BEFORE DELETE ON inventory_request_decisions BEGIN SELECT RAISE(ABORT,'request decisions are immutable'); END;
CREATE TRIGGER prevent_request_delete BEFORE DELETE ON inventory_requests BEGIN SELECT RAISE(ABORT,'inventory requests are retained as audit history'); END;
CREATE TRIGGER prevent_audit_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT,'audit events are immutable'); END;
CREATE TRIGGER prevent_audit_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT,'audit events are immutable'); END;
CREATE TRIGGER prevent_disposal_update BEFORE UPDATE ON disposals BEGIN SELECT RAISE(ABORT,'disposal history is immutable'); END;
CREATE TRIGGER prevent_disposal_delete BEFORE DELETE ON disposals BEGIN SELECT RAISE(ABORT,'disposal history is immutable'); END;
