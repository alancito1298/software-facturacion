# CajaClara — Sistema Multi-Comercio POS, Stock y Facturación Electrónica ARCA

Sistema web genérico multi-comercio de gestión de stock, proveedores, equivalencias, clientes, cuentas corrientes, parte diario, punto de venta (POS) y facturación electrónica integrada directamente con los Web Services de **ARCA (ex AFIP)** de Argentina.

## Stack Tecnológico
- **Backend:** NestJS (TypeScript), Swagger/OpenAPI (`/docs`), `class-validator`, Prisma ORM + PostgreSQL 16.
- **Integración ARCA:** Conector SOAP nativo (`WSAA` con firma CMS PKCS#7 y caché en PostgreSQL, `WSFEv1` con RG 5616 y `FECompConsultar` anti-duplicados, `ws_sr_padron_a5`, QR oficial de 13 campos).
- **Comprobantes:** PDF A4 fiscal y Ticket térmico (58/80 mm) con CAE y QR embebido (`pdfkit` + `qrcode`).
- **Frontend:** Next.js (App Router, TypeScript) + Tailwind CSS, optimizado para mostrador (atajos `F2`/`F8` y captura nativa de lector de código de barras USB/HID).

---

## Arranque Rápido Local

1. **Base de datos PostgreSQL 16:** configurar `backend/.env` (ver `backend/.env.example`) y correr:
   ```powershell
   npm --prefix backend run prisma:migrate -- --name init
   npm --prefix backend run prisma:seed
   ```
2. **Backend (puerto 3001 + Swagger en `/docs`):**
   ```powershell
   npm --prefix backend run start:dev
   ```
3. **Frontend (puerto 3000):**
   ```powershell
   npm --prefix frontend run dev
   ```
4. **Credenciales iniciales (seed):**
   - `ADMIN`: `admin` / `admin1234` (cambiar clave en `/usuarios` antes de pasar a producción)
   - `VENDEDOR`: `vendedor` / `vendedor1234`

## Arranque con Docker Compose

```powershell
copy .env.example .env
docker compose up -d --build
```

---

## Backups Automáticos de PostgreSQL

- **Generar backup comprimido (retiene los últimos 30):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\backup-db.ps1
  ```
- **Restaurar un backup:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\restore-db.ps1 -BackupFile .\backups\ferreteria_db_YYYYMMDD_HHMMSS.dump
  ```
- **Programar backup diario en Windows:** crear una tarea en el *Programador de Tareas* ejecutando `powershell.exe` con argumentos `-ExecutionPolicy Bypass -File "C:\ruta\software-facturacion\scripts\backup-db.ps1"`.

---

## Checklist de Pase a Producción con ARCA (ex AFIP)

1. **Seguridad previa:**
   - Definir claves aleatorias fuertes (mínimo 32 caracteres) en `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` y `CERT_ENCRYPTION_KEY` (cifra `arca.key.enc` en AES-256-GCM).
   - Cambiar las contraseñas por defecto de `admin` y `vendedor` desde `/usuarios`.
2. **Alta en ARCA Homologación (testing):**
   - Generar CSR y certificado en *WSASS* con Clave Fiscal.
   - Asociar los servicios **`wsfe`** (Facturación Electrónica) y **`ws_sr_padron_a5`** (Padrón Constancia de Inscripción).
   - En `/configuracion`, cargar CUIT, Razón Social, Condición IVA, Punto de Venta y subir `.crt` + `.key`.
   - Cambiar el ambiente a **`HOMOLOGACION`**, probar consulta de Padrón por CUIT y emitir una Factura + Nota de Crédito verificando CAE real y descarga de PDF A4 / Ticket 80mm.
3. **Pase a ARCA Producción:**
   - Dar de alta en ARCA un punto de venta específico de tipo **RECE para aplicativo y web services**.
   - Generar certificado productivo en *Administración de Certificados Digitales* y asociar **`wsfe`** y **`ws_sr_padron_a5`**.
   - Subir el nuevo `.crt` + `.key` productivo en `/configuracion`, seleccionar **`PRODUCCION`**, emitir un comprobante mínimo de prueba y anularlo con su correspondiente Nota de Crédito.
   - Monitorear el banner automático de vencimiento de certificado en `/` (avisa a los 30, 15 y 7 días).
