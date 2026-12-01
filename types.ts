/**
 * Representa um produto disponível na pastelaria.
 *
 * @interface Product
 *
 * @property {string} id - O identificador único do produto.
 * @property {string} name - O nome do produto.
 * @property {string} description - Uma descrição detalhada do produto.
 * @property {number} price - O preço do produto em moeda local.
 * @property {'Pastel' | 'Bebida' | 'Doce'} category - A categoria do produto, que pode ser um pastel, uma bebida ou um doce.
 * @property {string} imageUrl - A URL principal da imagem do produto.
 * @property {string[]} images - Lista de URLs de imagens do produto.
 * @property {string} videoUrl - A URL do vídeo do produto.
 */
/** Item do carrossel do produto: foto (URL) ou vídeo (link do YouTube) */
export interface ProductMedia {
  type: "image" | "video";
  url: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  priceRaw: number; // Preço bruto
  category: "Pastel" | "Bebida" | "Doce";
  imageUrl?: string;
  images?: string[];
  videoUrl: string;
  /** Links de vídeos do YouTube do produto */
  videos?: string[];
  /** Ordem do carrossel: fotos e vídeos intercalados */
  media?: ProductMedia[];
  popular?: boolean;
  stock?: number | null;
  stock_reserved?: number;
  stock_available?: number | null;
  // Reservado por vendas do admin: não trava o cliente, só entra no aviso do admin
  stock_reserved_admin?: number;
  stock_available_admin?: number | null;
  minStock?: number; // Estoque mínimo
  quantidadeVenda?: number; // Quantidade mínima de venda
  active?: boolean; // Produto ativo ou inativo
}

export interface OrderItem {
  productId: string;
  /** Id do produto como salvo pelo backend nos itens do pedido */
  id?: string;
  name: string;
  quantity: number;
  price: number;
  /** Preço de tabela quando o admin alterou o valor unitário na venda */
  originalPrice?: number;
  /** Quanto deste item já foi entregue ao cliente */
  deliveredQuantity?: number;
  /** false = item não segura reserva de estoque (pedido do admin ou liberado) */
  reserved?: boolean;
}

export interface PaymentSplit {
  method: "credit" | "debit" | "pix" | "cash" | "cheque" | "boleto";
  amount: number;
  installments?: number;
  cashReceived?: number;
  cashChange?: number;
}

export interface Order {
  id: string;
  userId: string;
  /** Nome do usuário que realizou o pedido (duplicado para histórico rápido) */
  userName?: string;
  items: OrderItem[];
  total: number;
  timestamp: string;
  status: "active" | "completed";
  observation?: string;
  // Novos campos para pagamento
  paymentType?: "online" | "presencial";
  paymentMethod?:
    | "credit"
    | "debit"
    | "pix"
    | "cash"
    | "cheque"
    | "boleto"
    | "mixed";
  /** Pagamento mesclado (paymentMethod "mixed"): valor de cada forma */
  paymentSplits?: PaymentSplit[];
  installments?: number;
  fee?: number;
  /** Pagamento em dinheiro: valor entregue pelo cliente */
  cashReceived?: number | null;
  /** Pagamento em dinheiro: troco devolvido */
  cashChange?: number | null;
  paymentStatus?: "pending" | "paid" | "authorized" | "canceled";
  entregueCliente?: boolean; // Indica se o pedido foi entregue ao cliente
  /** Venda do admin: o estoque é descontado conforme a entrega */
  deductOnDelivery?: boolean;
}

export type UserRole =
  | "customer"
  | "kitchen"
  | "admin"
  | "superadmin"
  | "admincustomer";

export interface User {
  id: string;
  name: string;
  cpf?: string;
  email?: string;
  telefone?: string;
  historico: Order[];
  pontos?: number;
  role?: UserRole; // Tipo de usuário: customer (padrão), kitchen ou admin
  // Painel admin: funcionário com login próprio e abas liberadas pelo master.
  // Sem staffId = admin master (acesso total).
  staffId?: string;
  username?: string;
  permissions?: string[];
}

export interface CartItem extends Product {
  quantity: number;
  // Item liberado via PIN de balcão mesmo sem estoque suficiente.
  forceOverride?: boolean;
  overrideToken?: string;
  // Preço de tabela, guardado quando o admin altera o valor unitário.
  originalPrice?: number;
}
