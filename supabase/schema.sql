-- ============================================================================
-- SCHEMA SQL CHO ỨNG DỤNG QUẢN LÝ CHI TIÊU CÁ NHÂN (EXPENSE TRACKER)
-- Tương thích Supabase (PostgreSQL) & đồng bộ 2 chiều với Python Desktop App
-- ============================================================================

-- Bật extension tạo UUID nếu chưa có
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. BẢNG TRANSACTIONS (Giao dịch thu/chi)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now()),
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now()),
    amount INTEGER NOT NULL CHECK (amount > 0),
    type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income')),
    category TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON public.transactions (user_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category
    ON public.transactions (user_id, category);

-- ----------------------------------------------------------------------------
-- 2. BẢNG CATEGORIES (Danh mục tùy chỉnh theo từng user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income')),
    color TEXT NOT NULL DEFAULT '#3b82f6',
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now()),
    CONSTRAINT categories_user_name_type_unique UNIQUE (user_id, name, type)
);

-- ----------------------------------------------------------------------------
-- 3. BẢNG BUDGETS (Ngân sách chi tiêu theo tháng: YYYY-MM)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-\d{2}$'),
    amount INTEGER NOT NULL CHECK (amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now()),
    CONSTRAINT budgets_user_month_unique UNIQUE (user_id, month_key)
);

-- ----------------------------------------------------------------------------
-- 4. BẢNG PRESETS (Nút nhập nhanh 1 chạm)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income')),
    category TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('Asia/Ho_Chi_Minh', now())
);

-- ----------------------------------------------------------------------------
-- 5. BẬT ROW LEVEL SECURITY (RLS) THEO USER_ID
-- ----------------------------------------------------------------------------
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presets ENABLE ROW LEVEL SECURITY;

-- Policies cho transactions
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions"
    ON public.transactions FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
CREATE POLICY "Users can insert own transactions"
    ON public.transactions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own transactions" ON public.transactions;
CREATE POLICY "Users can update own transactions"
    ON public.transactions FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own transactions" ON public.transactions;
CREATE POLICY "Users can delete own transactions"
    ON public.transactions FOR DELETE
    USING (auth.uid() = user_id);

-- Policies cho categories
DROP POLICY IF EXISTS "Users can view own categories" ON public.categories;
CREATE POLICY "Users can view own categories"
    ON public.categories FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own categories" ON public.categories;
CREATE POLICY "Users can insert own categories"
    ON public.categories FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own categories" ON public.categories;
CREATE POLICY "Users can update own categories"
    ON public.categories FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own categories" ON public.categories;
CREATE POLICY "Users can delete own categories"
    ON public.categories FOR DELETE
    USING (auth.uid() = user_id);

-- Policies cho budgets
DROP POLICY IF EXISTS "Users can view own budgets" ON public.budgets;
CREATE POLICY "Users can view own budgets"
    ON public.budgets FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own budgets" ON public.budgets;
CREATE POLICY "Users can insert own budgets"
    ON public.budgets FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own budgets" ON public.budgets;
CREATE POLICY "Users can update own budgets"
    ON public.budgets FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own budgets" ON public.budgets;
CREATE POLICY "Users can delete own budgets"
    ON public.budgets FOR DELETE
    USING (auth.uid() = user_id);

-- Policies cho presets
DROP POLICY IF EXISTS "Users can view own presets" ON public.presets;
CREATE POLICY "Users can view own presets"
    ON public.presets FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own presets" ON public.presets;
CREATE POLICY "Users can insert own presets"
    ON public.presets FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own presets" ON public.presets;
CREATE POLICY "Users can update own presets"
    ON public.presets FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own presets" ON public.presets;
CREATE POLICY "Users can delete own presets"
    ON public.presets FOR DELETE
    USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. TRIGGER TỰ ĐỘNG TẠO DỮ LIỆU MẶC ĐỊNH KHI USER ĐĂNG KÝ MỚI
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Danh mục Chi tiêu mặc định
    INSERT INTO public.categories (user_id, name, type, color, is_default)
    VALUES
        (NEW.id, 'Ăn uống', 'expense', '#3b82f6', true),
        (NEW.id, 'Di chuyển', 'expense', '#10b981', true),
        (NEW.id, 'Hóa đơn', 'expense', '#f59e0b', true),
        (NEW.id, 'Giải trí', 'expense', '#ef4444', true),
        (NEW.id, 'Khác', 'expense', '#8b5cf6', true),
        (NEW.id, 'Lương', 'income', '#059669', true),
        (NEW.id, 'Thưởng', 'income', '#0ea5e9', true),
        (NEW.id, 'Đầu tư', 'income', '#6366f1', true),
        (NEW.id, 'Khác', 'income', '#64748b', true)
    ON CONFLICT (user_id, name, type) DO NOTHING;

    -- Quick Presets mặc định
    INSERT INTO public.presets (user_id, label, amount, type, category, note)
    VALUES
        (NEW.id, 'Đổ xăng 40k', 40000, 'expense', 'Di chuyển', 'Đổ xăng'),
        (NEW.id, 'Cơm trưa 35k', 35000, 'expense', 'Ăn uống', 'Cơm trưa'),
        (NEW.id, 'Cà phê 25k', 25000, 'expense', 'Ăn uống', 'Cà phê'),
        (NEW.id, 'Gửi xe 5k', 5000, 'expense', 'Di chuyển', 'Gửi xe');

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_defaults ON auth.users;
CREATE TRIGGER on_auth_user_created_defaults
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user_defaults();

-- ----------------------------------------------------------------------------
-- 7. BẬT REALTIME (Tùy chọn - giúp Web & Python Desktop đồng bộ tức thì)
-- ----------------------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.budgets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.presets;
