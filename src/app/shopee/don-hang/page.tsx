import { SheetReportPage } from '@/components/SheetReport';

export default function Page() {
  return <SheetReportPage src="sp_orders" crumbs={['Shopee', 'Đơn hàng']} title="Đơn hàng Shopee" />;
}
