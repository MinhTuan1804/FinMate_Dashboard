import { useModuleTab } from './useModuleActions';
import { PageHeader } from '../Shared';
import { AiRulesPage, AiTryPanel } from '../AiPages';
import { CatalogPage } from '../CorePages';
import { ModuleTabs } from './ModuleParts';

const tabs: [string, string][] = [['categories', 'Danh mục'], ['rules', 'Thương hiệu và từ khóa']];

/**
 * Staff duy trì danh mục hệ thống, thương hiệu và từ khóa phân loại qua /ops/catalog/*: chỉ thêm, sửa, ẩn (không xóa, không đổi mã danh mục, không hoàn tác).
 * Không ẩn được danh mục được bảo vệ (income, loan, other): backend trả 422 PROTECTED_CATEGORY và trang hiện đúng thông báo đó.
 * Admin vẫn dùng các trang /categories và /settings/ai như cũ.
 */
export function StaffCatalogPage() {
  const tab = useModuleTab(tabs);
  return <>
    <PageHeader title="Danh mục và luật phân loại" description="Thêm, sửa hoặc ẩn danh mục hệ thống, thương hiệu và từ khóa. Không xóa được; mã danh mục không đổi được sau khi tạo." />
    <ModuleTabs tabs={tabs} />
    {tab === 'categories'
      ? <CatalogPage kind="categories" embedded apiBase="/ops/catalog/categories" />
      : <>
          <AiRulesPage title="Thương hiệu và từ khóa" keys={['brands', 'keywords', 'history']} historyChoices={[['brand', 'Thương hiệu'], ['keyword', 'Từ khóa']]} apiBase="/ops/catalog/ai-rules" />
          <AiTryPanel apiBase="/ops/catalog/ai-rules" />
        </>}
  </>;
}
