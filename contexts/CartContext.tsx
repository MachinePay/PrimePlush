import { useAuth } from "../contexts/AuthContext";
import React, {
  createContext,
  useState,
  useContext,
  ReactNode,
  useEffect,
} from "react";
import Swal from "sweetalert2";
import type { CartItem, Product } from "../types";

/*
  Define o formato do contexto do carrinho.
  - cartItems: lista de itens no carrinho
  - addToCart: adiciona um produto (ou incrementa quantidade se já existir)
  - removeFromCart: remove um item pelo id
  - updateQuantity: atualiza a quantidade de um item (se <= 0 remove)
  - clearCart: esvazia o carrinho
  - cartTotal: total calculado do carrinho
*/
interface CartContextType {
  cartItems: CartItem[];
  addToCart: (
    product: Product,
    override?: { forceOverride: boolean; overrideToken: string },
  ) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  updatePrice: (productId: string, price: number) => void;
  clearCart: () => void;
  cartTotal: number;
  observation: string;
  setObservation: (obs: string) => void;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
}

// Cria o contexto com tipo opcional (undefined por padrão até o Provider ser usado)
const CartContext = createContext<CartContextType | undefined>(undefined);

const getAvailableStock = (product: Product | CartItem): number | null => {
  if (product.stock_available !== undefined) return product.stock_available;
  if (product.stock !== undefined) return product.stock;
  return null;
};

// Disponível para o aviso do admin: desconta também o que vendas do admin
// ainda não entregues reservaram.
const getAdminAvailableStock = (product: Product | CartItem): number | null => {
  if (product.stock_available_admin !== undefined)
    return product.stock_available_admin;
  return getAvailableStock(product);
};

/*
  Provider do contexto do carrinho.
  Envolve a árvore de componentes que precisa acessar o carrinho.
  Recebe children como propriedade.
*/
export const CartProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  // 1. Inicialização Inteligente: Tenta ler do LocalStorage primeiro
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem("kiosk_cart");
      return savedCart ? JSON.parse(savedCart) : [];
    } catch (error) {
      console.error("Erro ao recuperar carrinho:", error);
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);
  const toggleCart = () => setIsCartOpen((prev) => !prev);

  const [observation, setObservation] = useState<string>(() => {
    try {
      return localStorage.getItem("kiosk_observation") || "";
    } catch (error) {
      console.error("Erro ao recuperar observação:", error);
      return "";
    }
  });

  // 2. Efeito de Persistência: Salva no LocalStorage sempre que o carrinho mudar
  useEffect(() => {
    try {
      localStorage.setItem("kiosk_cart", JSON.stringify(cartItems));
    } catch (error) {
      console.error("Erro ao salvar carrinho:", error);
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem("kiosk_observation", observation);
    } catch (error) {
      console.error("Erro ao salvar observação:", error);
    }
  }, [observation]);

  /*
    Adiciona um produto ao carrinho.
    - Valida se o produto tem estoque disponível (stock > 0)
    - Se o produto já existir (mesmo id), incrementa a quantidade em 1 (se houver estoque)
    - Caso contrário, adiciona o produto com quantity = 1.
    Usa a função de atualização baseada no estado anterior para evitar condições de corrida.
  */
  const { currentUser } = useAuth();
  const isAdminUser =
    currentUser?.role === "admincustomer" || currentUser?.role === "admin";

  // Admin pode pedir acima do estoque: só avisa quando a quantidade passa do
  // disponível (o estoque fica negativo quando o item for entregue).
  const warnAboveStock = (
    name: string,
    availableStock: number | null,
    before: number,
    after: number,
  ) => {
    if (availableStock === null) return;
    if (before <= availableStock && after > availableStock) {
      Swal.fire({
        icon: "warning",
        title: "Acima do estoque",
        text: `"${name}" tem só ${availableStock} unidade(s) disponível(is). O pedido vai passar do estoque.`,
        confirmButtonText: "Ok, continuar",
        confirmButtonColor: "#2563eb",
      });
    }
  };

  const addToCart = (
    product: Product,
    override?: { forceOverride: boolean; overrideToken: string },
  ) => {
    const availableStock = getAvailableStock(product);
    // Item já liberado via PIN no carrinho continua liberado nas próximas
    // adições pelo botão normal.
    const alreadyOverridden = cartItems.some(
      (item) => item.id === product.id && item.forceOverride,
    );
    const isOverridden =
      Boolean(override?.forceOverride && override?.overrideToken) ||
      alreadyOverridden;
    // Validação de estoque (pulada quando liberado via PIN de balcão ou admin)
    if (availableStock === 0 && !isOverridden && !isAdminUser) {
      Swal.fire({
        icon: "error",
        title: "Produto esgotado!",
        confirmButtonColor: "#2563eb",
      });
      return;
    }
    // Admin e cliente adicionam a mesma quantidade: o pacote do produto
    const addQuantidade = product.quantidadeVenda ?? 1;
    if (isAdminUser && !isOverridden) {
      const currentQty =
        cartItems.find((item) => item.id === product.id)?.quantity ?? 0;
      warnAboveStock(
        product.name,
        getAdminAvailableStock(product),
        currentQty,
        currentQty + addQuantidade,
      );
    }
    setCartItems((prevItems) => {
      const existingItem = prevItems.find((item) => item.id === product.id);
      if (existingItem) {
        const novaQuantidade = existingItem.quantity + addQuantidade;
        if (
          !isOverridden &&
          !isAdminUser &&
          availableStock !== null &&
          novaQuantidade > availableStock
        ) {
          Swal.fire({
            icon: "warning",
            title: "Estoque limitado!",
            text: `Máximo de ${availableStock} unidades disponíveis.`,
            confirmButtonColor: "#2563eb",
          });
          return prevItems;
        }
        return prevItems.map((item) =>
          item.id === product.id
            ? {
                ...item,
                quantity: novaQuantidade,
                forceOverride: item.forceOverride || isOverridden,
                overrideToken: override?.overrideToken || item.overrideToken,
              }
            : item,
        );
      }
      return [
        ...prevItems,
        {
          ...product,
          quantity: addQuantidade,
          forceOverride: isOverridden,
          overrideToken: override?.overrideToken,
        },
      ];
    });
  };

  /*
    Remove um item do carrinho pelo productId.
    Filtra os itens mantendo apenas os que não possuem o id informado.
  */
  const removeFromCart = (productId: string) => {
    setCartItems((prevItems) =>
      prevItems.filter((item) => item.id !== productId),
    );
  };

  /*
    Atualiza a quantidade de um item.
    - Se a quantidade informada for menor ou igual a zero, remove o item.
    - Caso contrário, mapeia os itens e atualiza a quantidade do item correspondente.
  */
  const updateQuantity = (productId: string, quantity: number) => {
    const current = cartItems.find((i) => i.id === productId);
    if (current && isAdminUser && !current.forceOverride) {
      warnAboveStock(
        current.name,
        getAdminAvailableStock(current),
        current.quantity,
        quantity,
      );
    }
    setCartItems((prevItems) => {
      const item = prevItems.find((i) => i.id === productId);
      if (!item) return prevItems;
      const quantidadeVenda = item.quantidadeVenda ?? 1;
      const availableStock = getAvailableStock(item);
      let novaQuantidade = Math.max(quantity, 0);
      // Admin e item liberado via PIN de balcão não travam na quantidade
      // disponível.
      if (!item.forceOverride && !isAdminUser && novaQuantidade > 0) {
        novaQuantidade =
          Math.round(novaQuantidade / quantidadeVenda) * quantidadeVenda;
        if (availableStock !== null && novaQuantidade > availableStock) {
          novaQuantidade = availableStock;
        }
      }
      if (novaQuantidade <= 0) {
        return prevItems.filter((i) => i.id !== productId);
      }
      return prevItems.map((i) =>
        i.id === productId ? { ...i, quantity: novaQuantidade } : i,
      );
    });
  };

  /*
    Altera o valor unitário de um item (venda do admin para outro cliente).
    Guarda o preço de tabela em originalPrice na primeira alteração.
  */
  const updatePrice = (productId: string, price: number) => {
    if (!Number.isFinite(price) || price < 0) return;
    setCartItems((prevItems) =>
      prevItems.map((i) =>
        i.id === productId
          ? { ...i, originalPrice: i.originalPrice ?? i.price, price }
          : i,
      ),
    );
  };

  // Limpa o carrinho, definindo a lista de itens como vazia
  // O useEffect atualizará o localStorage automaticamente
  const clearCart = () => {
    setCartItems([]);
    setObservation("");
  };

  // Calcula o total do carrinho somando price * quantity de cada item
  const cartTotal = cartItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );

  // Fornece o estado e as funções do carrinho para os componentes filhos
  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        removeFromCart,
        updateQuantity,
        updatePrice,
        clearCart,
        cartTotal,
        observation,
        setObservation,
        isCartOpen,
        openCart,
        closeCart,
        toggleCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

/*
  Hook customizado para consumir o contexto do carrinho.
  Lança um erro se usado fora do CartProvider, ajudando a detectar uso incorreto.
*/
export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
