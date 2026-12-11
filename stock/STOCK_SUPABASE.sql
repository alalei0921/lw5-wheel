-- 仓储已部署的 stock_items 表继续沿用其现有访问策略。
-- 仅增加当前前端上传完整物品资料所需的列，旧行和旧客户端可继续读取。
alter table public.stock_items add column if not exists item_meta jsonb;
