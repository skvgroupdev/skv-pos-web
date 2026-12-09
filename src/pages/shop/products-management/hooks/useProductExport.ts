import { useState } from "react";
import { toast } from "sonner";
import type { Product, ProductFilters } from "@/api/products";
import { getProducts } from "@/api/products";
import {
    DEFAULT_EXPORT_COLUMN_KEYS,
    exportProductsToExcel,
} from "../services/productExportService";
import type { ProductsResponse } from "../services/productManagementService";

const FETCH_PAGE_SIZE = 200;
const MAX_FETCH_PAGES = 50;

export type ExportScope = "all" | "filtered";

/** ດຶງສິນຄ້າທຸກໜ້າ (ຕາມ filter ທີ່ສົ່ງເຂົ້າມາ) */
const fetchAllProducts = async (search?: string, filters?: ProductFilters) => {
    const products: Product[] = [];

    for (let page = 1; page <= MAX_FETCH_PAGES; page += 1) {
        const response = (await getProducts(page, FETCH_PAGE_SIZE, search, filters)) as ProductsResponse;
        const rows = response?.data || [];
        products.push(...rows);

        const totalPages = response?.pagination?.totalPages ?? 1;
        if (rows.length === 0 || page >= totalPages) break;
    }

    return products;
};

interface UseProductExportParams {
    filters: ProductFilters;
    searchTerm: string;
    shopName?: string;
}

export const useProductExport = ({ filters, searchTerm, shopName }: UseProductExportParams) => {
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [columnKeys, setColumnKeys] = useState<string[]>(DEFAULT_EXPORT_COLUMN_KEYS);
    const [scope, setScope] = useState<ExportScope>("all");

    const toggleColumn = (key: string) => {
        setColumnKeys((keys) => {
            return keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key];
        });
    };

    const resetColumns = () => setColumnKeys(DEFAULT_EXPORT_COLUMN_KEYS);

    const handleExport = async () => {
        if (isExporting) return;
        if (columnKeys.length === 0) {
            toast.error("ກະລຸນາເລືອກຢ່າງໜ້ອຍ 1 ຄອລັມນ์");
            return;
        }

        setIsExporting(true);
        try {
            const useFilters = scope === "filtered";
            const products = await fetchAllProducts(
                useFilters ? searchTerm : undefined,
                useFilters ? filters : undefined
            );

            if (products.length === 0) {
                toast.error("ບໍ່ມີສິນຄ້າໃຫ້ export");
                return;
            }

            await exportProductsToExcel({
                products,
                columnKeys,
                shopName,
                scopeLabel: useFilters ? "ສິນຄ້າຕາມຕົວກອງປັດຈຸບັນ" : "ສິນຄ້າທັງໝົດ",
            });

            toast.success(`Export ສຳເລັດ ${products.length} ລາຍການ`);
            setIsExportModalOpen(false);
        } catch (error) {
            console.error("Failed to export products", error);
            toast.error("Export ບໍ່ສຳເລັດ ກະລຸນາລອງໃໝ່");
        } finally {
            setIsExporting(false);
        }
    };

    return {
        columnKeys,
        handleExport,
        isExportModalOpen,
        isExporting,
        resetColumns,
        scope,
        setIsExportModalOpen,
        setScope,
        toggleColumn,
    };
};
