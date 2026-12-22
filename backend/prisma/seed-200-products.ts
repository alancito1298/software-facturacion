import crypto from 'node:crypto';
import { PrismaClient, StockMovementType } from '@prisma/client';

const prisma = new PrismaClient();

function makeEan13(base12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(base12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${base12}${check}`;
}

interface ProductSpec {
  name: string;
  brand: string;
  category: string;
  supplier: string;
  costPrice: number;
  marginPercent: number;
  ivaRate?: number;
  minStock: number;
  initialStock: number;
  description?: string;
}

function buildCatalog(): ProductSpec[] {
  const items: ProductSpec[] = [];

  const addVariants = (
    category: string,
    supplier: string,
    baseName: string,
    brand: string,
    variants: Array<{
      label: string;
      cost: number;
      margin?: number;
      min?: number;
      stock?: number;
      iva?: number;
    }>,
  ) => {
    for (const v of variants) {
      items.push({
        name: `${baseName} ${v.label}`.trim(),
        brand,
        category,
        supplier,
        costPrice: v.cost,
        marginPercent: v.margin ?? 50,
        ivaRate: v.iva ?? 21,
        minStock: v.min ?? 10,
        initialStock: v.stock ?? 30,
      });
    }
  };

  // 1. Bulonería y Fijaciones (25 artículos)
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Tornillo Madera Fix Dorado',
    'Tel',
    [
      { label: '3.5 x 25mm (x unidad)', cost: 22, margin: 70, min: 100, stock: 500 },
      { label: '4.0 x 35mm (x unidad)', cost: 28, margin: 70, min: 100, stock: 420 },
      { label: '4.5 x 50mm (x unidad)', cost: 38, margin: 70, min: 100, stock: 360 },
      { label: '5.0 x 60mm (x unidad)', cost: 48, margin: 65, min: 80, stock: 290 },
      { label: '5.0 x 80mm (x unidad)', cost: 65, margin: 65, min: 80, stock: 60 },
    ],
  );
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Bulón Hexagonal Zincado c/ Tuerca',
    'Bulonera Nacional',
    [
      { label: '1/4" x 1"', cost: 110, margin: 60, min: 50, stock: 220 },
      { label: '1/4" x 2"', cost: 155, margin: 60, min: 50, stock: 180 },
      { label: '5/16" x 1.1/2"', cost: 195, margin: 60, min: 50, stock: 150 },
      { label: '3/8" x 2"', cost: 280, margin: 55, min: 40, stock: 130 },
      { label: '1/2" x 3"', cost: 520, margin: 55, min: 30, stock: 95 },
    ],
  );
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Tarugo Nylon SX c/ Tope',
    'Fischer',
    [
      { label: '5mm', cost: 52, margin: 60, min: 100, stock: 340 },
      { label: '6mm', cost: 65, margin: 60, min: 100, stock: 410 },
      { label: '10mm', cost: 135, margin: 55, min: 60, stock: 190 },
      { label: '12mm', cost: 210, margin: 55, min: 40, stock: 110 },
    ],
  );
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Remache Pop Aluminio',
    'Rapid',
    [
      { label: '3.2 x 8mm (x100 u)', cost: 1850, margin: 55, min: 10, stock: 34 },
      { label: '3.2 x 12mm (x100 u)', cost: 2100, margin: 55, min: 10, stock: 28 },
      { label: '4.0 x 10mm (x100 u)', cost: 2450, margin: 55, min: 10, stock: 25 },
      { label: '4.8 x 14mm (x100 u)', cost: 3100, margin: 50, min: 8, stock: 19 },
    ],
  );
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Clavo Punta París',
    'Acindar',
    [
      { label: '1.1/2" x 1kg', cost: 3600, margin: 45, min: 10, stock: 26 },
      { label: '2" x 1kg', cost: 3500, margin: 45, min: 10, stock: 32 },
      { label: '2.1/2" x 1kg', cost: 3450, margin: 45, min: 10, stock: 24 },
      { label: '3" x 1kg', cost: 3400, margin: 45, min: 8, stock: 6 },
    ],
  );
  addVariants(
    'Bulonería y Fijaciones',
    'Bulonera del Centro S.A.',
    'Arandela Plana Zincada',
    'Bulonera Nacional',
    [
      { label: '1/4" (x100 u)', cost: 1400, margin: 60, min: 10, stock: 40 },
      { label: '5/16" (x100 u)', cost: 1750, margin: 60, min: 10, stock: 35 },
      { label: '3/8" (x100 u)', cost: 2200, margin: 60, min: 10, stock: 30 },
    ],
  );

  // 2. Herramientas Manuales (25 artículos)
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Llave Combinada Cr-V',
    'Bremen',
    [
      { label: '8mm', cost: 3200, margin: 50, min: 6, stock: 18 },
      { label: '10mm', cost: 3600, margin: 50, min: 8, stock: 24 },
      { label: '12mm', cost: 4100, margin: 50, min: 6, stock: 20 },
      { label: '13mm', cost: 4400, margin: 50, min: 8, stock: 22 },
      { label: '14mm', cost: 4800, margin: 50, min: 6, stock: 16 },
      { label: '17mm', cost: 5900, margin: 48, min: 5, stock: 14 },
      { label: '19mm', cost: 6800, margin: 48, min: 5, stock: 12 },
    ],
  );
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Destornillador Plano Imantado',
    'Stanley',
    [
      { label: '3 x 75mm', cost: 2900, margin: 50, min: 6, stock: 19 },
      { label: '5 x 100mm', cost: 3500, margin: 50, min: 8, stock: 25 },
      { label: '6 x 150mm', cost: 4200, margin: 50, min: 6, stock: 17 },
    ],
  );
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Pinza Profesional Aislada',
    'Bahco',
    [
      { label: 'de Punta Media Caña 6"', cost: 15800, margin: 42, min: 4, stock: 11 },
      { label: 'Alicate Corte Oblicuo 6"', cost: 16400, margin: 42, min: 4, stock: 9 },
      { label: 'Pico de Loro 10" 250mm', cost: 19500, margin: 40, min: 4, stock: 3 },
      { label: 'de Fuerza Presión 10" Curva', cost: 14200, margin: 45, min: 5, stock: 13 },
    ],
  );
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Nivel de Mano Aluminio Magnético',
    'Stanley',
    [
      { label: '30cm', cost: 7200, margin: 48, min: 5, stock: 14 },
      { label: '60cm', cost: 11800, margin: 45, min: 4, stock: 10 },
    ],
  );
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Cutter Trincheta Metálica 18mm',
    'Olfa',
    [
      { label: 'c/ Traba Rueda', cost: 4800, margin: 50, min: 10, stock: 32 },
      { label: 'Repuesto Hojas 18mm (x10 u)', cost: 2600, margin: 55, min: 15, stock: 45 },
    ],
  );
  addVariants(
    'Herramientas Manuales',
    'Herramientas del Sur S.R.L.',
    'Herramienta de Albañilería',
    'El Abuelo',
    [
      { label: 'Cuchara de Albañil N°7', cost: 8900, margin: 45, min: 6, stock: 16 },
      { label: 'Cuchara de Albañil N°8', cost: 9600, margin: 45, min: 6, stock: 15 },
      { label: 'Llana Dentada 8x8mm Acero', cost: 7400, margin: 48, min: 5, stock: 12 },
      { label: 'Fratacho Plástico 28x14cm', cost: 3900, margin: 52, min: 8, stock: 22 },
      { label: 'Balde de Albañil Reforzado 12L', cost: 4200, margin: 50, min: 10, stock: 28 },
      { label: 'Serrucho Carpintero 20" Dientes Templados', cost: 10500, margin: 45, min: 4, stock: 9 },
      { label: 'Arco de Sierra Regulable 12"', cost: 6800, margin: 48, min: 6, stock: 14 },
    ],
  );

  // 3. Electricidad (25 artículos)
  addVariants(
    'Electricidad',
    'Electro Mayorista CABA S.A.',
    'Cable Unipolar Normalizado IRAM (x Metro)',
    'Prysmian',
    [
      { label: '1.5mm Celeste', cost: 420, margin: 55, min: 100, stock: 400 },
      { label: '1.5mm Marrón', cost: 420, margin: 55, min: 100, stock: 380 },
      { label: '2.5mm Celeste', cost: 680, margin: 55, min: 100, stock: 450 },
      { label: '2.5mm Marrón', cost: 680, margin: 55, min: 100, stock: 420 },
      { label: '2.5mm Verde/Amarillo Tierra', cost: 680, margin: 55, min: 80, stock: 260 },
      { label: '4.0mm Marrón', cost: 1080, margin: 50, min: 60, stock: 180 },
      { label: '6.0mm Negro', cost: 1620, margin: 50, min: 40, stock: 90 },
    ],
  );
  addVariants(
    'Electricidad',
    'Electro Mayorista CABA S.A.',
    'Llave Termomagnética Bipolar Curva C',
    'Sica',
    [
      { label: '2x10A', cost: 8600, margin: 45, min: 8, stock: 22 },
      { label: '2x20A', cost: 9100, margin: 45, min: 10, stock: 30 },
      { label: '2x25A', cost: 9400, margin: 45, min: 10, stock: 25 },
      { label: '2x32A', cost: 10200, margin: 45, min: 8, stock: 18 },
    ],
  );
  addVariants(
    'Electricidad',
    'Electro Mayorista CABA S.A.',
    'Disyuntor Diferencial Bipolar 30mA',
    'Schneider',
    [
      { label: '2x25A Easy9', cost: 28500, margin: 38, min: 4, stock: 12 },
      { label: '2x40A Easy9', cost: 31200, margin: 38, min: 4, stock: 9 },
    ],
  );
  addVariants(
    'Electricidad',
    'Electro Mayorista CABA S.A.',
    'Módulo Bastidor Siglo XXI',
    'Cambre',
    [
      { label: 'Toma Corriente 10A 2P+T Blanco', cost: 1850, margin: 55, min: 20, stock: 75 },
      { label: 'Toma Corriente 20A Aire Acondicionado', cost: 2600, margin: 55, min: 12, stock: 36 },
      { label: 'Interruptor 1 Punto 10A Blanco', cost: 1650, margin: 55, min: 20, stock: 80 },
      { label: 'Interruptor Combinación 10A Blanco', cost: 2100, margin: 55, min: 15, stock: 42 },
      { label: 'Tapa Bastidor 3 Módulos Blanca', cost: 1400, margin: 55, min: 20, stock: 65 },
    ],
  );
  addVariants(
    'Electricidad',
    'Electro Mayorista CABA S.A.',
    'Iluminación LED',
    'Philips',
    [
      { label: 'Lámpara Bulbo E27 9W Luz Cálida', cost: 1850, margin: 55, min: 20, stock: 58 },
      { label: 'Lámpara Bulbo E27 15W Luz Fría', cost: 2800, margin: 55, min: 15, stock: 40 },
      { label: 'Tubo LED Vidrio 18W 120cm Luz Fría', cost: 4200, margin: 50, min: 12, stock: 32 },
      { label: 'Reflector LED Exterior 30W IP65 Frío', cost: 8900, margin: 45, min: 6, stock: 15 },
      { label: 'Reflector LED Exterior 50W IP65 Frío', cost: 12400, margin: 45, min: 6, stock: 4 },
      { label: 'Ficha Macho 10A 3 Patas Planas', cost: 1150, margin: 60, min: 25, stock: 70 },
      { label: 'Caño Corrugado PVC 3/4" Blanco (x25m)', cost: 9800, margin: 45, min: 5, stock: 14 },
    ],
  );

  // 4. Plomería y Sanitarios (25 artículos)
  addVariants(
    'Plomería y Sanitarios',
    'Sanitarios y Plomería Norte',
    'Caño Termofusión Agua Fría/Caliente PN20 (x4m)',
    'Acqua System',
    [
      { label: '20mm (1/2")', cost: 5200, margin: 45, min: 15, stock: 45 },
      { label: '25mm (3/4")', cost: 7400, margin: 45, min: 12, stock: 38 },
      { label: '32mm (1")', cost: 11600, margin: 45, min: 8, stock: 22 },
    ],
  );
  addVariants(
    'Plomería y Sanitarios',
    'Sanitarios y Plomería Norte',
    'Accesorio Termofusión',
    'Acqua System',
    [
      { label: 'Codo 90° 20mm', cost: 480, margin: 65, min: 30, stock: 120 },
      { label: 'Codo 90° 25mm', cost: 690, margin: 65, min: 25, stock: 95 },
      { label: 'Te 20mm', cost: 620, margin: 65, min: 25, stock: 85 },
      { label: 'Te 25mm', cost: 890, margin: 65, min: 20, stock: 70 },
      { label: 'Cupla 20mm', cost: 390, margin: 65, min: 30, stock: 110 },
      { label: 'Codo c/ Rosca Hembra 20mm x 1/2"', cost: 2400, margin: 55, min: 15, stock: 48 },
      { label: 'Unión Doble 20mm', cost: 3100, margin: 55, min: 10, stock: 32 },
    ],
  );
  addVariants(
    'Plomería y Sanitarios',
    'Sanitarios y Plomería Norte',
    'Desagüe PVC Reforzado 3.2mm',
    'Awaduct',
    [
      { label: 'Caño 110mm x 4m', cost: 16500, margin: 40, min: 6, stock: 18 },
      { label: 'Caño 63mm x 4m', cost: 9200, margin: 42, min: 6, stock: 15 },
      { label: 'Caño 40mm x 4m', cost: 5800, margin: 45, min: 8, stock: 24 },
      { label: 'Codo 90° M-H 110mm', cost: 3400, margin: 50, min: 10, stock: 28 },
      { label: 'Ramal Y 110mm', cost: 5600, margin: 50, min: 6, stock: 16 },
    ],
  );
  addVariants(
    'Plomería y Sanitarios',
    'Sanitarios y Plomería Norte',
    'Grifería y Repuestos Sanitarios',
    'FV',
    [
      { label: 'Canilla de Servicio Esférica 1/2" Cromada', cost: 12800, margin: 42, min: 6, stock: 17 },
      { label: 'Flexible Mallado 1/2" x 50cm', cost: 6100, margin: 50, min: 10, stock: 26 },
      { label: 'Sifón Simple Extensible Pileta Cocina', cost: 4300, margin: 52, min: 8, stock: 24 },
      { label: 'Sifón Doble Pileta Cocina c/ Descarga Lavarropas', cost: 7200, margin: 50, min: 6, stock: 14 },
      { label: 'Flotante p/ Tanque de Agua 1/2" Varilla Bronce', cost: 8400, margin: 45, min: 5, stock: 13 },
      { label: 'Válvula de Descarga Mochila Inodoro Universal', cost: 11200, margin: 45, min: 5, stock: 11 },
      { label: 'Llave de Paso Esférica Bronce 3/4"', cost: 10900, margin: 45, min: 6, stock: 4 },
      { label: 'Sopapa Metálica Pileta Cocina 1.1/2"', cost: 3600, margin: 55, min: 10, stock: 28 },
      { label: 'Sellador de Roscas Hidro3 x 50cc', cost: 3200, margin: 55, min: 12, stock: 34 },
      { label: 'Cinta Teflón 1/2" x 10m', cost: 550, margin: 70, min: 30, stock: 110 },
    ],
  );

  // 5. Pinturería (20 artículos)
  addVariants(
    'Pinturería',
    'Pinturería Mayorista Argentina',
    'Pintura Látex y Esmaltes',
    'Alba',
    [
      { label: 'Látex Interior Mate Blanco x 10L', cost: 54000, margin: 35, min: 4, stock: 9 },
      { label: 'Látex Interior Mate Blanco x 20L', cost: 96000, margin: 32, min: 3, stock: 6 },
      { label: 'Látex Exterior Frentes Blanco x 4L', cost: 28500, margin: 38, min: 5, stock: 14 },
      { label: 'Látex Exterior Frentes Blanco x 20L', cost: 112000, margin: 32, min: 3, stock: 5 },
      { label: 'Esmalte Sintético Brillante Blanco x 1L', cost: 11500, margin: 42, min: 8, stock: 22 },
      { label: 'Esmalte Sintético Brillante Negro x 1L', cost: 11500, margin: 42, min: 8, stock: 18 },
      { label: 'Esmalte Sintético Satinado Blanco x 1L', cost: 12200, margin: 42, min: 6, stock: 15 },
      { label: 'Convertidor de Óxido 3 en 1 Negro x 1L', cost: 13800, margin: 40, min: 6, stock: 16 },
    ],
  );
  addVariants(
    'Pinturería',
    'Pinturería Mayorista Argentina',
    'Impermeabilizantes y Preparación',
    'Tersuave',
    [
      { label: 'Membrana Líquida Fibrada Blanca x 4kg', cost: 26800, margin: 38, min: 4, stock: 12 },
      { label: 'Membrana Líquida Fibrada Blanca x 20kg', cost: 108000, margin: 32, min: 3, stock: 2 },
      { label: 'Fijador Sellador al Agua Concentrado x 1L', cost: 6900, margin: 48, min: 8, stock: 20 },
      { label: 'Enduido Plástico Interior x 1kg', cost: 3400, margin: 52, min: 12, stock: 34 },
      { label: 'Enduido Plástico Interior x 4kg', cost: 9800, margin: 45, min: 8, stock: 21 },
      { label: 'Aguarrás Mineral x 1L', cost: 3800, margin: 50, min: 15, stock: 42 },
      { label: 'Thinner Sello de Oro x 1L', cost: 5100, margin: 48, min: 12, stock: 30 },
    ],
  );
  addVariants(
    'Pinturería',
    'Pinturería Mayorista Argentina',
    'Accesorios de Pinturería',
    'El Galgo',
    [
      { label: 'Pincel Virola 1 N°10 (25mm)', cost: 2100, margin: 55, min: 12, stock: 35 },
      { label: 'Pincel Virola 1 N°15 (38mm)', cost: 2900, margin: 55, min: 12, stock: 32 },
      { label: 'Pincel Virola 1 N°20 (50mm)', cost: 3900, margin: 55, min: 10, stock: 28 },
      { label: 'Bandeja Plástica p/ Rodillo 22cm', cost: 2400, margin: 55, min: 10, stock: 26 },
      { label: 'Cinta de Enmascarar Pintor 24mm x 40m', cost: 2200, margin: 58, min: 20, stock: 55 },
    ],
  );

  // 6. Herramientas Eléctricas (15 artículos)
  addVariants(
    'Herramientas Eléctricas',
    'Herramientas del Sur S.R.L.',
    'Herramienta Eléctrica',
    'Bosch',
    [
      { label: 'Taladro Percutor GSB 550 RE 550W 13mm', cost: 78000, margin: 32, min: 2, stock: 6, iva: 10.5 },
      { label: 'Amoladora Angular GWS 700 710W 115mm', cost: 69000, margin: 32, min: 3, stock: 8, iva: 10.5 },
      { label: 'Atornillador Inalámbrico GSR 120-LI 12V c/ 2 Bat', cost: 138000, margin: 30, min: 2, stock: 4, iva: 10.5 },
      { label: 'Sierra Caladora GST 650 450W', cost: 84000, margin: 32, min: 2, stock: 5, iva: 10.5 },
      { label: 'Lijadora Orbital GSS 140 220W', cost: 72000, margin: 32, min: 2, stock: 4, iva: 10.5 },
    ],
  );
  addVariants(
    'Herramientas Eléctricas',
    'Herramientas del Sur S.R.L.',
    'Herramienta Eléctrica',
    'Makita',
    [
      { label: 'Rotomartillo SDS Plus HR2470 780W', cost: 195000, margin: 28, min: 2, stock: 3, iva: 10.5 },
      { label: 'Sierra Circular HS7010 1600W 7.1/4"', cost: 172000, margin: 30, min: 2, stock: 4, iva: 10.5 },
      { label: 'Amoladora Angular GA4530 720W 115mm', cost: 88000, margin: 30, min: 2, stock: 5, iva: 10.5 },
      { label: 'Taladro Atornillador DF333DWYE 12V', cost: 152000, margin: 30, min: 2, stock: 1, iva: 10.5 },
      { label: 'Sopladora Eléctrica UB1103 600W', cost: 96000, margin: 32, min: 2, stock: 3, iva: 10.5 },
    ],
  );
  addVariants(
    'Herramientas Eléctricas',
    'Herramientas del Sur S.R.L.',
    'Soldadora y Compresor',
    'Lusqtoff',
    [
      { label: 'Soldadora Inverter Iron 100 100A', cost: 118000, margin: 30, min: 2, stock: 4, iva: 10.5 },
      { label: 'Soldadora Inverter Iron 250 180A', cost: 165000, margin: 28, min: 2, stock: 3, iva: 10.5 },
      { label: 'Máscara Fotosensible Automática ST-1X', cost: 34000, margin: 38, min: 3, stock: 7 },
      { label: 'Compresor de Aire 25L 2HP Monofásico', cost: 185000, margin: 28, min: 2, stock: 2, iva: 10.5 },
      { label: 'Hidrolavadora HL120 1400W 110 Bar', cost: 124000, margin: 30, min: 2, stock: 4 },
    ],
  );

  // 7. Cerrajería y Herrajes (20 artículos)
  addVariants(
    'Cerrajería y Herrajes',
    'Bulonera del Centro S.A.',
    'Cerradura Doble Paleta',
    'Kallay',
    [
      { label: 'Modelo 4000 Puerta Exterior', cost: 24500, margin: 40, min: 4, stock: 12 },
      { label: 'Modelo 4003 Angosta Carpintería Metálica', cost: 21800, margin: 40, min: 4, stock: 10 },
      { label: 'Modelo 503 Interior Común', cost: 13200, margin: 45, min: 6, stock: 18 },
      { label: 'Modelo 2002 Seguridad Caja Reforzada', cost: 36500, margin: 38, min: 3, stock: 7 },
    ],
  );
  addVariants(
    'Cerrajería y Herrajes',
    'Bulonera del Centro S.A.',
    'Candado Bronce Macizo Doble Traba',
    'Sekur',
    [
      { label: '30mm', cost: 5200, margin: 50, min: 8, stock: 24 },
      { label: '40mm', cost: 7400, margin: 50, min: 8, stock: 22 },
      { label: '50mm', cost: 10600, margin: 48, min: 6, stock: 16 },
      { label: '60mm Arco Largo', cost: 14800, margin: 45, min: 4, stock: 9 },
    ],
  );
  addVariants(
    'Cerrajería y Herrajes',
    'Bulonera del Centro S.A.',
    'Herrajes de Puerta y Mueble',
    'Bronzen',
    [
      { label: 'Bisagra Munición Acero 100x88mm (Par)', cost: 6800, margin: 48, min: 8, stock: 24 },
      { label: 'Bisagra Cazoleta 35mm Recta (x unidad)', cost: 1450, margin: 55, min: 20, stock: 80 },
      { label: 'Bisagra Cazoleta 35mm Codo 9 (x unidad)', cost: 1550, margin: 55, min: 20, stock: 65 },
      { label: 'Picaporte Doble Balancín Aluminio Anodizado', cost: 11400, margin: 45, min: 6, stock: 15 },
      { label: 'Picaporte Doble Balancín Acero Inoxidable', cost: 16200, margin: 42, min: 5, stock: 12 },
      { label: 'Pasador Cerrojo Zincado 100mm', cost: 2600, margin: 55, min: 10, stock: 30 },
      { label: 'Corredera Telescópica 400mm (Par)', cost: 5800, margin: 50, min: 10, stock: 28 },
      { label: 'Corredera Telescópica 450mm (Par)', cost: 6400, margin: 50, min: 10, stock: 26 },
      { label: 'Corredera Telescópica 500mm (Par)', cost: 7100, margin: 50, min: 8, stock: 20 },
      { label: 'Cierrapuertas Hidráulico Aéreo 45-65kg', cost: 24800, margin: 40, min: 3, stock: 6 },
      { label: 'Tope de Puerta Media Luna Goma/Inox', cost: 2900, margin: 55, min: 10, stock: 25 },
      { label: 'Burlete Autoadhesivo EPDM Perfil D (x6m)', cost: 4200, margin: 55, min: 10, stock: 30 },
    ],
  );

  // 8. Adhesivos y Selladores (15 artículos)
  addVariants(
    'Adhesivos y Selladores',
    'Pinturería Mayorista Argentina',
    'Sellador Silicona Cartucho 280ml',
    'Siloc',
    [
      { label: 'Acética Transparente', cost: 4400, margin: 50, min: 12, stock: 38 },
      { label: 'Acética Blanca Antihongos Baño/Cocina', cost: 4800, margin: 50, min: 12, stock: 34 },
      { label: 'Neutra Transparente Vidrio/Aluminio', cost: 5600, margin: 48, min: 10, stock: 25 },
      { label: 'Sellador Acrílico Pintable Blanco', cost: 3600, margin: 52, min: 12, stock: 30 },
      { label: 'Espuma de Poliuretano Expansiva 500ml', cost: 6900, margin: 48, min: 8, stock: 20 },
    ],
  );
  addVariants(
    'Adhesivos y Selladores',
    'Pinturería Mayorista Argentina',
    'Adhesivos y Pegamentos',
    'Suprabond',
    [
      { label: 'Adhesivo de Contacto Transparente 125ml', cost: 3400, margin: 52, min: 10, stock: 28 },
      { label: 'Adhesivo de Contacto Extra Fuerte 500ml', cost: 8200, margin: 48, min: 6, stock: 16 },
      { label: 'Masilla Epoxi Artesano 100g', cost: 2800, margin: 55, min: 15, stock: 42 },
      { label: 'Adhesivo Epoxi Transparente 10 Minutos 23g', cost: 4100, margin: 52, min: 10, stock: 26 },
      { label: 'Cianoacrilato Instantáneo 20g', cost: 3200, margin: 55, min: 15, stock: 38 },
      { label: 'Cola Vinílica Carpintero D3 x 1kg', cost: 6500, margin: 48, min: 8, stock: 22 },
      { label: 'Pistola Aplicadora Esqueleto p/ Cartucho', cost: 4600, margin: 50, min: 6, stock: 15 },
      { label: 'Cinta Doble Faz Espuma Montaje 19mm x 5m', cost: 3900, margin: 55, min: 10, stock: 29 },
      { label: 'Cinta Duct Tape Plateada Reforzada 48mm x 25m', cost: 6200, margin: 50, min: 8, stock: 19 },
      { label: 'Lubricante Multiuso Aerosol WD-40 240ml', cost: 7400, margin: 45, min: 12, stock: 5 },
    ],
  );

  // 9. Abrasivos y Corte (15 artículos)
  addVariants(
    'Abrasivos y Corte',
    'Herramientas del Sur S.R.L.',
    'Disco de Corte y Desbaste 115mm (4.1/2")',
    'Tyrolit',
    [
      { label: 'Corte Fino Metal/Inox 1.0mm', cost: 1150, margin: 60, min: 30, stock: 120 },
      { label: 'Corte Metal 1.6mm', cost: 1250, margin: 60, min: 25, stock: 90 },
      { label: 'Desbaste Metal 6.4mm', cost: 2100, margin: 55, min: 15, stock: 45 },
      { label: 'Flap Láminas Grano 60', cost: 2600, margin: 55, min: 15, stock: 40 },
      { label: 'Flap Láminas Grano 80', cost: 2600, margin: 55, min: 15, stock: 38 },
      { label: 'Diamantado Segmentado Hormigón/Ladrillo', cost: 5800, margin: 48, min: 8, stock: 22 },
      { label: 'Diamantado Continuo Porcelanato/Cerámica', cost: 6400, margin: 48, min: 8, stock: 18 },
    ],
  );
  addVariants(
    'Abrasivos y Corte',
    'Herramientas del Sur S.R.L.',
    'Mecha y Broca',
    'Aliafor',
    [
      { label: 'Mecha Widia Pared 6mm', cost: 1400, margin: 60, min: 15, stock: 48 },
      { label: 'Mecha Widia Pared 8mm', cost: 1800, margin: 60, min: 15, stock: 42 },
      { label: 'Mecha Widia Pared 10mm', cost: 2300, margin: 58, min: 12, stock: 34 },
      { label: 'Mecha Acero Rápido HSS 4mm', cost: 1200, margin: 60, min: 15, stock: 40 },
      { label: 'Mecha Acero Rápido HSS 6mm', cost: 1900, margin: 60, min: 15, stock: 36 },
      { label: 'Hoja de Lija al Agua Grano 120', cost: 420, margin: 70, min: 30, stock: 110 },
      { label: 'Hoja de Lija al Agua Grano 220', cost: 420, margin: 70, min: 30, stock: 105 },
      { label: 'Hoja de Lija Madera Grano 80', cost: 380, margin: 70, min: 30, stock: 95 },
    ],
  );

  // 10. Jardinería y Riego (15 artículos)
  addVariants(
    'Jardinería y Riego',
    'Sanitarios y Plomería Norte',
    'Riego y Jardinería',
    'Gardena',
    [
      { label: 'Manguera Reforzada Mallada 1/2" x 15m', cost: 14500, margin: 45, min: 5, stock: 14 },
      { label: 'Manguera Reforzada Mallada 1/2" x 25m', cost: 22800, margin: 42, min: 4, stock: 10 },
      { label: 'Acople Rápido Manguera 1/2" c/ Stop', cost: 2200, margin: 55, min: 15, stock: 44 },
      { label: 'Conector Canilla Rosca 1/2" - 3/4"', cost: 1650, margin: 58, min: 15, stock: 50 },
      { label: 'Pistola de Riego 7 Funciones Gatillo', cost: 6800, margin: 48, min: 6, stock: 18 },
      { label: 'Aspersor Giratorio 3 Brazos Base Plástica', cost: 5400, margin: 50, min: 6, stock: 15 },
      { label: 'Tijera de Podar Bypass 8" Mango Antideslizante', cost: 11200, margin: 45, min: 5, stock: 12 },
      { label: 'Tijera Cortacerco Hoja Ondulada 20"', cost: 16400, margin: 42, min: 4, stock: 8 },
      { label: 'Pala Ancha Estampada Cabo Madera', cost: 15800, margin: 42, min: 4, stock: 9 },
      { label: 'Pala de Punta Corazón Cabo Madera', cost: 16200, margin: 42, min: 4, stock: 11 },
      { label: 'Rastrillo Jardín 14 Dientes Acero c/ Cabo', cost: 10400, margin: 45, min: 4, stock: 10 },
      { label: 'Tanza p/ Bordeadora Redonda 2.0mm x 15m', cost: 2900, margin: 55, min: 12, stock: 36 },
      { label: 'Tanza p/ Desmalezadora Cuadrada 2.5mm x 50m', cost: 8600, margin: 48, min: 6, stock: 16 },
      { label: 'Guante de Trabajo Moteado Algodón/PVC (Par)', cost: 1450, margin: 60, min: 20, stock: 65 },
      { label: 'Guante de Cuero Descarne Reforzado (Par)', cost: 4800, margin: 50, min: 10, stock: 28 },
    ],
  );

  return items;
}

async function main() {
  const catalog = buildCatalog();
  if (catalog.length !== 200) {
    throw new Error(`Se esperaban 200 artículos y se generaron ${catalog.length}`);
  }

  const admin = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
  });
  if (!admin) {
    throw new Error('No se encontró un usuario ADMIN. Ejecutá prisma:seed primero.');
  }

  const warehouse =
    (await prisma.warehouse.findFirst({ where: { isDefault: true } })) ??
    (await prisma.warehouse.findFirst());
  if (!warehouse) {
    throw new Error('No se encontró ningún depósito (Warehouse). Ejecutá prisma:seed primero.');
  }

  // Asegurar categorías
  const uniqueCategories = [...new Set(catalog.map((c) => c.category))];
  const categoryMap = new Map<string, string>();
  for (const name of uniqueCategories) {
    const cat = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categoryMap.set(name, cat.id);
  }

  // Cargar proveedores existentes por nombre
  const suppliers = await prisma.supplier.findMany();
  const supplierMap = new Map<string, string>(suppliers.map((s) => [s.name, s.id]));

  // Verificar SKUs ya existentes para idempotencia
  const skus = catalog.map((_, idx) => `FER-${String(idx + 1).padStart(4, '0')}`);
  const existingProducts = await prisma.product.findMany({
    where: { sku: { in: skus } },
    select: { sku: true },
  });
  const existingSkuSet = new Set(existingProducts.map((p) => p.sku));

  const productsToInsert: Array<{
    id: string;
    sku: string;
    barcode: string;
    name: string;
    description: string | null;
    brand: string;
    categoryId: string | null;
    costPrice: number;
    marginPercent: number;
    salePrice: number;
    ivaRate: number;
    minStock: number;
  }> = [];

  const balancesToInsert: Array<{
    productId: string;
    warehouseId: string;
    quantity: number;
  }> = [];

  const movementsToInsert: Array<{
    productId: string;
    warehouseId: string;
    type: StockMovementType;
    quantityDelta: number;
    balanceAfter: number;
    unitCost: number;
    reason: string;
    userId: string;
  }> = [];

  const productSuppliersToInsert: Array<{
    productId: string;
    supplierId: string;
    supplierSku: string;
    costPrice: number;
    isPrimary: boolean;
  }> = [];

  for (let i = 0; i < catalog.length; i++) {
    const spec = catalog[i];
    const num = String(i + 1).padStart(4, '0');
    const sku = `FER-${num}`;

    if (existingSkuSet.has(sku)) {
      continue;
    }

    const id = crypto.randomUUID();
    const barcode = makeEan13(`77920000${num}`);
    const salePrice = Math.round(spec.costPrice * (1 + spec.marginPercent / 100) * 100) / 100;

    productsToInsert.push({
      id,
      sku,
      barcode,
      name: spec.name,
      description: spec.description ?? `${spec.name} - Marca ${spec.brand}`,
      brand: spec.brand,
      categoryId: categoryMap.get(spec.category) ?? null,
      costPrice: spec.costPrice,
      marginPercent: spec.marginPercent,
      salePrice,
      ivaRate: spec.ivaRate ?? 21,
      minStock: spec.minStock,
    });

    balancesToInsert.push({
      productId: id,
      warehouseId: warehouse.id,
      quantity: spec.initialStock,
    });

    movementsToInsert.push({
      productId: id,
      warehouseId: warehouse.id,
      type: StockMovementType.PURCHASE_IN,
      quantityDelta: spec.initialStock,
      balanceAfter: spec.initialStock,
      unitCost: spec.costPrice,
      reason: 'Carga masiva de 200 artículos de ejemplo',
      userId: admin.id,
    });

    const supplierId = supplierMap.get(spec.supplier);
    if (supplierId) {
      productSuppliersToInsert.push({
        productId: id,
        supplierId,
        supplierSku: `SUP-${num}`,
        costPrice: spec.costPrice,
        isPrimary: true,
      });
    }
  }

  if (productsToInsert.length > 0) {
    await prisma.product.createMany({
      data: productsToInsert,
      skipDuplicates: true,
    });

    await prisma.stockBalance.createMany({
      data: balancesToInsert,
      skipDuplicates: true,
    });

    await prisma.stockMovement.createMany({
      data: movementsToInsert,
    });

    if (productSuppliersToInsert.length > 0) {
      await prisma.productSupplier.createMany({
        data: productSuppliersToInsert,
        skipDuplicates: true,
      });
    }
  }

  const totalProducts = await prisma.product.count();
  console.log(
    `Carga completada: ${productsToInsert.length} artículos nuevos insertados (omitidos por existir: ${existingSkuSet.size}). Total en catálogo: ${totalProducts}.`,
  );
}

main()
  .catch((err) => {
    console.error('Error cargando artículos de ejemplo:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
