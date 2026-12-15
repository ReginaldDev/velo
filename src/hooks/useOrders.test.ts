import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createOrder, getOrderByNumber, type DbOrder } from './useOrders';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

const mockDbOrder: DbOrder = {
  id: 'uuid-1',
  order_number: 'VLO-ABC123',
  color: 'glacier-blue',
  wheel_type: 'sport',
  optionals: null,
  customer_name: 'Maria Clara Silva',
  customer_email: 'maria@example.com',
  customer_phone: '(11) 99999-9999',
  customer_cpf: '123.456.789-00',
  payment_method: 'financiamento',
  total_price: 42000,
  status: 'APROVADO',
  created_at: '2026-12-15T12:00:00Z',
  updated_at: '2026-12-15T12:00:00Z',
};

describe('useOrders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createOrder', () => {
    it('generates VLO order number, maps customer data, and preserves store', async () => {
      const single = vi.fn().mockResolvedValue({ data: mockDbOrder, error: null });
      const select = vi.fn().mockReturnValue({ single });
      const insert = vi.fn().mockReturnValue({ select });
      vi.mocked(supabase.from).mockReturnValue({ insert } as never);

      const result = await createOrder({
        configuration: {
          exteriorColor: 'glacier-blue',
          interiorColor: 'carbon-black',
          wheelType: 'sport',
          optionals: ['precision-park'],
        },
        totalPrice: 42000,
        customer: {
          name: 'Maria',
          lastname: 'Clara Silva',
          email: 'maria@example.com',
          phone: '(11) 99999-9999',
          document: '123.456.789-00',
          store: 'Velô Paulista - Av. Paulista, 1000',
        },
        paymentMethod: 'financiamento',
        status: 'APROVADO',
      });

      expect(supabase.from).toHaveBeenCalledWith('orders');
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({
          order_number: expect.stringMatching(/^VLO-[A-Z0-9]{6}$/),
          customer_name: 'Maria Clara Silva',
          customer_cpf: '123.456.789-00',
          total_price: 42000,
        })
      );
      expect(result.error).toBeNull();
      expect(result.order).toMatchObject({
        id: 'VLO-ABC123',
        totalPrice: 42000,
        status: 'APROVADO',
        configuration: {
          exteriorColor: 'glacier-blue',
          wheelType: 'sport',
          optionals: [],
        },
        customer: {
          name: 'Maria',
          lastname: 'Clara Silva',
          store: 'Velô Paulista - Av. Paulista, 1000',
        },
      });
    });

    it('returns error message when Supabase insert fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const single = vi.fn().mockResolvedValue({ data: null, error: { message: 'DB insert failed' } });
      const select = vi.fn().mockReturnValue({ single });
      const insert = vi.fn().mockReturnValue({ select });
      vi.mocked(supabase.from).mockReturnValue({ insert } as never);

      const result = await createOrder({
        configuration: {
          exteriorColor: 'glacier-blue',
          interiorColor: 'carbon-black',
          wheelType: 'aero',
          optionals: [],
        },
        totalPrice: 40000,
        customer: {
          name: 'João',
          lastname: 'Souza',
          email: 'joao@example.com',
          phone: '(11) 98888-8888',
          document: '111.222.333-44',
          store: 'Velô Morumbi',
        },
        paymentMethod: 'avista',
        status: 'APROVADO',
      });

      expect(result).toEqual({ order: null, error: 'DB insert failed' });
    });
  });

  describe('getOrderByNumber', () => {
    it('normalizes order number with trim and uppercase and maps DbOrder', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: mockDbOrder, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      const result = await getOrderByNumber('  vlo-abc123  ');

      expect(eq).toHaveBeenCalledWith('order_number', 'VLO-ABC123');
      expect(result.error).toBeNull();
      expect(result.order?.id).toBe('VLO-ABC123');
      expect(result.order?.configuration.optionals).toEqual([]);
      expect(result.order?.customer).toMatchObject({
        name: 'Maria',
        lastname: 'Clara Silva',
      });
    });

    it('returns null order and null error when order is not found', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      const result = await getOrderByNumber('VLO-000000');

      expect(result).toEqual({ order: null, error: null });
    });

    it('returns error message when Supabase query fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: { message: 'Query timeout' } });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      const result = await getOrderByNumber('VLO-ABC123');

      expect(result).toEqual({ order: null, error: 'Query timeout' });
    });
  });
});
