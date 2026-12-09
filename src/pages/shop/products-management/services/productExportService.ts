import type { Product } from "@/api/products";

export interface ProductExportColumn {
    key: string;
    label: string;
    /** ຄວາມກວ້າງຄອລັມນ์ໃນ Excel (ປະມານ 1 ຕົວອັກສອນ) */
    width: number;
    align: "left" | "center" | "right";
    numeric?: boolean;
    /** ບັງຄັບເປັນ text — ກັນ Excel ອ່ານເລກຍາວເປັນ 8.85E+12 */
    text?: boolean;
    value: (product: Product, index: number) => string | number;
}

/** ຄອລັມນ์ທັງໝົດທີ່ເລືອກ export ໄດ້ */
export const PRODUCT_EXPORT_COLUMNS: ProductExportColumn[] = [
    { key: "index", label: "ລຳດັບ", width: 5, align: "center", value: (_p, i) => i + 1 },
    { key: "name", label: "ຊື່ສິນຄ້າ", width: 26, align: "left", value: (p) => p.name },
    { key: "barcode", label: "ບາໂຄດ", width: 15, align: "left", text: true, value: (p) => (p.barcode ? String(p.barcode) : "") },
    { key: "category", label: "ໝວດໝູ່", width: 13, align: "left", value: (p) => p.category || "" },
    { key: "brand", label: "ແບຣນ", width: 12, align: "left", value: (p) => p.brand || "" },
    { key: "modelName", label: "ລຸ້ນ", width: 12, align: "left", value: (p) => p.modelName || "" },
    { key: "sku", label: "SKU", width: 12, align: "left", text: true, value: (p) => (p.sku ? String(p.sku) : "") },
    { key: "supplier", label: "ຜູ້ສະໜອງ", width: 14, align: "left", value: (p) => p.supplier || "" },
    { key: "unit", label: "ຫົວໜ່ວຍ", width: 9, align: "center", value: (p) => p.unit || "" },
    { key: "costPrice", label: "ຕົ້ນທຶນ", width: 12, align: "right", numeric: true, value: (p) => p.costPrice || 0 },
    { key: "sellPrice", label: "ລາຄາຂາຍ", width: 12, align: "right", numeric: true, value: (p) => p.sellPrice || 0 },
    { key: "wholesalePrice", label: "ລາຄາຂາຍສົ່ງ", width: 13, align: "right", numeric: true, value: (p) => p.wholesalePrice || 0 },
    { key: "stock", label: "ຈຳນວນໃນສາງ", width: 11, align: "center", numeric: true, value: (p) => p.stock || 0 },
    { key: "minStock", label: "ສາງຕ່ຳສຸດ", width: 10, align: "center", numeric: true, value: (p) => p.minStock ?? 0 },
    { key: "stockValue", label: "ມູນຄ່າສາງ", width: 14, align: "right", numeric: true, value: (p) => (p.costPrice || 0) * (p.stock || 0) },
    { key: "status", label: "ສະຖານະ", width: 10, align: "center", value: (p) => (p.status === "active" ? "ໃຊ້ງານ" : "ປິດ") },
];

/** ຄອລັມນ์ເລີ່ມຕົ້ນ — ພໍດີ A4 ແນວຕັ້ງ */
export const DEFAULT_EXPORT_COLUMN_KEYS = [
    "index",
    "name",
    "barcode",
    "category",
    "sellPrice",
    "wholesalePrice",
    "costPrice",
    "stock",
];

/** ຄວາມກວ້າງສູງສຸດທີ່ພິມລົງ A4 ແນວຕັ້ງໄດ້ແບບບໍ່ຕ້ອງຫຍໍ້ */
export const A4_PORTRAIT_WIDTH_BUDGET = 95;

export const getExportColumns = (keys: string[]) => {
    return PRODUCT_EXPORT_COLUMNS.filter((column) => keys.includes(column.key));
};

export const getExportTotalWidth = (keys: string[]) => {
    return getExportColumns(keys).reduce((sum, column) => sum + column.width, 0);
};

const buildFileName = (shopName?: string) => {
    const date = new Date().toISOString().slice(0, 10);
    const name = (shopName || "products").replace(/[\\/:*?"<>|]/g, "").trim();
    return `${name || "products"}-${date}.xlsx`;
};

const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
};

export interface ExportProductsOptions {
    products: Product[];
    columnKeys: string[];
    shopName?: string;
    scopeLabel: string;
}

export const exportProductsToExcel = async ({
    products,
    columnKeys,
    shopName,
    scopeLabel,
}: ExportProductsOptions) => {
    const columns = getExportColumns(columnKeys);
    if (columns.length === 0) throw new Error("ຍັງບໍ່ໄດ້ເລືອກຄອລັມນ์");

    // ExcelJS ເປັນ UMD bundle — ບາງ bundler ຫໍ່ exports ໄວ້ໃນ default
    const excelModule = await import("exceljs");
    const ExcelJS = "Workbook" in excelModule
        ? excelModule
        : (excelModule as { default: typeof excelModule }).default;

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("ລາຍຊື່ສິນຄ້າ", {
        pageSetup: {
            paperSize: 9, // A4
            orientation: "portrait",
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            horizontalCentered: true,
            margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
        },
        headerFooter: { oddFooter: "&C&P / &N" },
    });

    sheet.columns = columns.map((column) => ({
        key: column.key,
        width: column.width,
        style: {
            font: { name: "Phetsarath OT", size: 10 },
            alignment: { horizontal: column.align, vertical: "middle", wrapText: column.key === "name" },
            numFmt: column.numeric ? "#,##0" : column.text ? "@" : undefined,
        },
    }));

    const lastColumn = columns.length;
    const titleRow = sheet.addRow([shopName ? `ລາຍຊື່ສິນຄ້າ — ${shopName}` : "ລາຍຊື່ສິນຄ້າ"]);
    sheet.mergeCells(titleRow.number, 1, titleRow.number, lastColumn);
    titleRow.getCell(1).font = { name: "Phetsarath OT", size: 14, bold: true };
    titleRow.getCell(1).alignment = { horizontal: "center" };

    const metaRow = sheet.addRow([
        `${scopeLabel} · ທັງໝົດ ${products.length} ລາຍການ · ວັນທີ ${new Date().toLocaleDateString("lo-LA")}`,
    ]);
    sheet.mergeCells(metaRow.number, 1, metaRow.number, lastColumn);
    metaRow.getCell(1).font = { name: "Phetsarath OT", size: 9, color: { argb: "FF64748B" } };
    metaRow.getCell(1).alignment = { horizontal: "center" };

    sheet.addRow([]);

    const headerRow = sheet.addRow(columns.map((column) => column.label));
    headerRow.height = 22;
    headerRow.eachCell((cell) => {
        cell.font = { name: "Phetsarath OT", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });

    products.forEach((product, index) => {
        const row = sheet.addRow(columns.map((column) => column.value(product, index)));
        row.eachCell((cell, colNumber) => {
            if (columns[colNumber - 1]?.text) {
                cell.value = String(cell.value ?? "");
                cell.numFmt = "@";
            }
            cell.border = {
                top: { style: "thin", color: { argb: "FFE2E8F0" } },
                left: { style: "thin", color: { argb: "FFE2E8F0" } },
                bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
                right: { style: "thin", color: { argb: "FFE2E8F0" } },
            };
        });
    });

    // ຕຶງຫົວຕາຕະລາງເວລາເລື່ອນ ແລະ ຕອນພິມທຸກໆໜ້າ
    sheet.views = [{ state: "frozen", ySplit: headerRow.number }];
    sheet.pageSetup.printTitlesRow = `${headerRow.number}:${headerRow.number}`;

    const buffer = await workbook.xlsx.writeBuffer();
    downloadBlob(
        new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        buildFileName(shopName)
    );
};
