import type { CreateProductDto, Product } from "@/api/products";

export interface ProductsResponse {
    data: Product[];
    summary?: ProductStats;
    pagination?: {
        total: number;
        totalPages: number;
    };
}

export interface ProductStats {
    lowStock: number;
    outOfStock: number;
    potentialProfit: number;
    projectedRevenue: number;
    totalItems: number;
    totalProducts: number;
    totalValue: number;
}

export interface TenantSummary {
    shopName?: string;
    name?: string;
    subscriptionPlan?: "BASIC" | "PRO" | "ENTERPRISE";
}

export const PRODUCT_PAGE_LIMIT = 50;
/** ລຳດັບເດີມຂອງໜ້າຈັດການສິນຄ້າ — ຕຳແໜ່ງສິນຄ້າຄົງທີ່ ຈື່ບ່ອນໄດ້ */
export const DEFAULT_PRODUCT_SORT = "best_selling";
export const PRODUCT_SEARCH_KEY = "product-search";
export const PRODUCT_FILTERS_KEY = "product-filters";
export const PRODUCT_PAGE_KEY = "product-page";

export const createEmptyProductForm = (barcode = ""): CreateProductDto => ({
    name: "",
    category: "",
    costPrice: 0,
    costCurrency: "LAK",
    sellPrice: 0,
    wholesalePrice: 0,
    stock: 0,
    minStock: 0,
    unit: "",
    barcode,
    brand: "",
    modelName: "",
    status: "active",
    description: "",
    supplier: "",
    sku: "",
    images: [],
    imageVariants: [],
    catalog: {
        No: "",
        code: "",
        page: "",
        number: "",
    },
});

export const createProductFormFromProduct = (product: Product): CreateProductDto => ({
    name: product.name,
    category: product.category || "",
    costPrice: product.costPrice,
    costCurrency: product.costCurrency || "LAK",
    sellPrice: product.sellPrice,
    wholesalePrice: product.wholesalePrice || 0,
    stock: product.stock,
    unit: product.unit,
    barcode: product.barcode || "",
    brand: product.brand || "",
    modelName: product.modelName || "",
    status: product.status || "active",
    description: product.description || "",
    supplier: product.supplier || "",
    sku: product.sku || "",
    minStock: product.minStock ?? 0,
    images: product.images || [],
    imageVariants: product.imageVariants || [],
    catalog: {
        No: product.catalog?.No || "",
        code: product.catalog?.code || "",
        page: product.catalog?.page || "",
        number: product.catalog?.number || "",
    },
});

export const getProductStats = (productsData?: ProductsResponse): ProductStats => {
    if (productsData?.summary) return productsData.summary;

    const products = productsData?.data || [];
    const totalItems = products.length;
    const totalProducts = products.reduce((sum, p) => sum + p.stock, 0);
    const lowStock = products.filter((product) => {
        return product.stock > 0 && (product.minStock ?? 0) > 0 && product.stock <= (product.minStock ?? 0);
    }).length;
    const outOfStock = products.filter((product) => product.stock <= 0).length;
    const totalValue = products.reduce((sum, product) => {
        return sum + product.costPrice * product.stock;
    }, 0);
    const potentialProfit = products.reduce((sum, product) => {
        return sum + (product.sellPrice - product.costPrice) * product.stock;
    }, 0);
    const projectedRevenue = products.reduce((sum, p) => {
        return sum + (p.wholesalePrice && p.wholesalePrice > 0 ? p.wholesalePrice : p.sellPrice) * p.stock;
    }, 0);

    return { lowStock, outOfStock, potentialProfit, projectedRevenue, totalItems, totalProducts, totalValue };
};

export const formatCurrency = (value: number) => {
    return `₭${value?.toLocaleString() || 0}`;
};

const isSameDay = (a: Date, b: Date) => {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
};

export const isUpdatedToday = (updatedAt?: string) => {
    if (!updatedAt) return false;
    const date = new Date(updatedAt);
    if (Number.isNaN(date.getTime())) return false;
    return isSameDay(date, new Date());
};

/** "ວັນນີ້ 14:30" / "ມື້ວານ 09:05" / "05/12/25" */
export const formatUpdatedAt = (updatedAt?: string) => {
    if (!updatedAt) return "";
    const date = new Date(updatedAt);
    if (Number.isNaN(date.getTime())) return "";

    const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const today = new Date();
    if (isSameDay(date, today)) return `ວັນນີ້ ${time}`;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (isSameDay(date, yesterday)) return `ມື້ວານ ${time}`;

    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" });
};

export const isBasicPlan = (tenant?: TenantSummary) => {
    return tenant?.subscriptionPlan === "BASIC";
};
