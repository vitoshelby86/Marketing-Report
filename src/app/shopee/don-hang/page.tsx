import { SheetReportPage } from '@/components/SheetReport';

export default function Page() {
  return <SheetReportPage src="sp_orders" crumbs={['Bán hàng', 'Đơn Shopee']} title="Đơn hàng Shopee" />;
}
