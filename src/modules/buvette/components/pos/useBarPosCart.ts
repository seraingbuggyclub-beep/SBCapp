'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarCategory,
  BarItem,
  BarCartItem,
  BarSession,
  BarPaymentMethod,
  MemberBalanceItem,
} from '@/types/models';
import {
  getBarCatalogue,
  getActiveBarSession,
  createPosOrder,
  getMembersBalancesList,
  getBarRegisters,
} from '../../actions';
import type { BarRegisterItem } from '../../schemas/register.schema';
import { sortBarItems } from '../../utils/beverage-branding';

export interface PosNotification {
  text: string;
  type: 'success' | 'error';
}

export function useBarPosCart() {
  const [categories, setCategories] = useState<BarCategory[]>([]);
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [activeRegisterId, setActiveRegisterId] = useState<string | null>(null);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [session, setSession] = useState<BarSession | null>(null);
  const [loading, setLoading] = useState(true);

  const [cart, setCart] = useState<BarCartItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedBuyer, setSelectedBuyer] = useState<MemberBalanceItem | null>(null);
  const [membersList, setMembersList] = useState<MemberBalanceItem[]>([]);

  const [cashReceived, setCashReceived] = useState<string>('');
  const [msg, setMsg] = useState<PosNotification | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const loadPosData = useCallback(async (overrideRegisterId?: string | null) => {
    setLoading(true);
    const [catRes, regRes, membersRes] = await Promise.all([
      getBarCatalogue(),
      getBarRegisters(),
      getMembersBalancesList(),
    ]);

    const regList = regRes.registers || [];
    setRegisters(regList);
    setIsAdminUser(regRes.isAdmin);

    const chosenId =
      overrideRegisterId ??
      activeRegisterId ??
      regRes.assignedRegisterId ??
      regList.find((r) => r.is_admin_register)?.id ??
      regList[0]?.id ??
      null;

    setActiveRegisterId(chosenId);
    const sessRes = await getActiveBarSession(chosenId);

    setCategories(catRes.data || []);
    setSession(sessRes.session);
    const updatedMembers = membersRes.data || [];
    setMembersList(updatedMembers);
    setSelectedBuyer((prev) =>
      prev ? updatedMembers.find((m) => m.id === prev.id) || prev : null
    );
    setLoading(false);
  }, [activeRegisterId]);

  const switchRegister = useCallback(
    async (registerId: string) => {
      setActiveRegisterId(registerId);
      setCart([]);
      setMsg(null);
      await loadPosData(registerId);
    },
    [loadPosData]
  );

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.item.selling_price * line.quantity, 0),
    [cart]
  );

  const changeDue = useMemo(() => {
    const received = Number(cashReceived || 0);
    return Math.max(0, received - cartTotal);
  }, [cashReceived, cartTotal]);

  const filteredItems = useMemo(() => {
    const raw =
      selectedCategory === 'all'
        ? categories.flatMap((c) => c.items || [])
        : categories.find((c) => c.id === selectedCategory)?.items || [];
    return sortBarItems(raw);
  }, [categories, selectedCategory]);

  const addToCart = (item: BarItem) => {
    if (item.stock_quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        if (existing.quantity >= item.stock_quantity) return prev;
        return prev.map((line) =>
          line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const updateQuantity = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.item.id === itemId) {
            const newQty = Math.min(line.item.stock_quantity, line.quantity + delta);
            return newQty > 0 ? { ...line, quantity: newQty } : null;
          }
          return line;
        })
        .filter(Boolean) as BarCartItem[]
    );
  };

  const clearCart = () => {
    setCart([]);
    setSelectedBuyer(null);
    setCashReceived('');
  };

  const handleCheckout = async (
    paymentMethod: BarPaymentMethod,
    onSuccessCloseModals?: () => void
  ) => {
    if (cart.length === 0) {
      setMsg({ text: 'Le panier est vide.', type: 'error' });
      return;
    }

    if (paymentMethod === 'WALLET' && !selectedBuyer) {
      setMsg({
        text: 'Veuillez scanner ou sélectionner un membre pour payer par portefeuille.',
        type: 'error',
      });
      return;
    }

    if (paymentMethod === 'TAB' && !selectedBuyer) {
      setMsg({
        text: 'Veuillez scanner ou sélectionner un membre pour mettre sur ardoise.',
        type: 'error',
      });
      return;
    }

    setCheckoutLoading(true);
    setMsg(null);

    const res = await createPosOrder({
      sessionId: session?.id || null,
      registerId: activeRegisterId,
      buyerId: selectedBuyer?.id || null,
      items: cart.map((c) => ({ itemId: c.item.id, quantity: c.quantity })),
      paymentMethod,
      cashGiven: paymentMethod === 'CASH' ? Number(cashReceived || cartTotal) : undefined,
    });

    setCheckoutLoading(false);

    if (res.success) {
      let successText = `Encaissement de ${cartTotal.toFixed(2)} € validé (${paymentMethod}) !`;
      if (paymentMethod === 'CASH' && res.changeDue && res.changeDue > 0) {
        successText += ` Rendu monnaie : ${res.changeDue.toFixed(2)} €`;
      }
      setMsg({ text: successText, type: 'success' });
      clearCart();
      onSuccessCloseModals?.();
      loadPosData();
    } else {
      setMsg({ text: res.error || "Erreur lors de l'encaissement.", type: 'error' });
    }
  };

  return {
    categories,
    registers,
    activeRegisterId,
    activeRegister: registers.find((r) => r.id === activeRegisterId) || null,
    isAdminUser,
    switchRegister,
    session,
    setSession,
    loading,
    cart,
    selectedCategory,
    setSelectedCategory,
    selectedBuyer,
    setSelectedBuyer,
    membersList,
    cashReceived,
    setCashReceived,
    msg,
    setMsg,
    checkoutLoading,
    cartTotal,
    changeDue,
    filteredItems,
    loadPosData,
    addToCart,
    updateQuantity,
    clearCart,
    handleCheckout,
  };
}
