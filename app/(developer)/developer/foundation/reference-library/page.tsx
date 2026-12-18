"use client";

import { useState } from "react";
import RefCrudSection from "@/components/foundation/RefCrudSection";

const GROUPS = [
  {
    label: "الموقع والهيكل",
    tabs: [
      { key: "site_categories", label: "تصنيفات المواقع" },
      { key: "point_types", label: "أنواع نقاط الانتشار" },
      { key: "manpower_roles", label: "الأدوار الوظيفية" },
      { key: "equipment_types", label: "أنواع المعدات" },
    ],
    usedIn: "تُستخدم في: الموقع والعقد",
  },
  {
    label: "الحوادث",
    tabs: [
      { key: "incident", label: "تصنيفات الحوادث" },
    ],
    usedIn: "تُستخدم في: بلاغات الحوادث",
  },
  {
    label: "التقارير والمسئوليات",
    tabs: [
      { key: "report_categories", label: "تصنيفات التقارير" },
      { key: "responsibilities", label: "المسئوليات" },
    ],
    usedIn: "⚠ قابلة للتعديل من مدير الموقع كمان (شاشة الأحداث اليومية)",
  },
  {
    label: "التدريب",
    tabs: [{ key: "training_topics", label: "كتالوج مواضيع التدريب" }],
    usedIn: "تُستخدم في: موديول التدريب (ميداني + أمن وسلامة)",
  },
];

export default function ReferenceLibraryPage() {
  const [openGroup, setOpenGroup] = useState(0);
  const [activeTab, setActiveTab] = useState("site_categories");

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-gray-900">المكتبة المرجعية</h1>
        <p className="text-xs text-gray-500 mt-0.5">البيانات الأساسية التي يعتمد عليها النظام — مقسّمة حسب الموضوع</p>
      </div>

      <div className="flex overflow-x-auto gap-2 pb-2 -mx-4 px-4" style={{ scrollbarWidth: "none" }}>
        {GROUPS.map((group, i) => (
          <button
            key={group.label}
            onClick={() => { setOpenGroup(i); setActiveTab(group.tabs[0].key); }}
            className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border ${
              openGroup === i
                ? "bg-brand-700 text-white border-brand-700"
                : "bg-white text-gray-600 border-gray-200 hover:border-brand-300"
            }`}
          >
            {group.label}
          </button>
        ))}
      </div>

      <p className="text-[11px] text-brand-500 -mx-4 px-4 mt-1">{GROUPS[openGroup].usedIn}</p>

      <div className="flex overflow-x-auto gap-2 pb-3 pt-2 -mx-4 px-4 border-t border-gray-50 mt-2" style={{ scrollbarWidth: "none" }}>
        {GROUPS[openGroup].tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border ${
              activeTab === tab.key
                ? "bg-brand-900 text-white border-brand-900"
                : "bg-white text-gray-600 border-gray-200 hover:border-brand-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {activeTab === "manpower_roles" && (
          <RefCrudSection tableName="ref_manpower_roles" prefix="ROL" />
        )}
        {activeTab === "equipment_types" && (
          <RefCrudSection tableName="ref_equipment_types" prefix="EQP" />
        )}
        {activeTab === "incident" && (
          <div className="space-y-8">
            <RefCrudSection
              tableName="ref_incident_categories"
              prefix="INC"
              sectionLabel="فئات الحوادث"
            />
            <div className="border-t border-gray-100 pt-6">
              <RefCrudSection
                tableName="ref_incident_severities"
                prefix="SEV"
                sectionLabel="درجات الخطورة"
              />
            </div>
          </div>
        )}
        {activeTab === "report_categories" && (
          <RefCrudSection
            tableName="ref_report_categories"
            prefix="RPT"
            siteScoped
            extraFields={[
              {
                key: "section_kind",
                label: "نوع القسم",
                type: "select",
                options: [
                  { value: "log", label: "سجل (وقائع مفصلة)" },
                  { value: "counter", label: "عداد يومي" },
                ],
              },
            ]}
          />
        )}
        {activeTab === "responsibilities" && (
          <RefCrudSection tableName="ref_responsibilities" prefix="RSP" siteScoped />
        )}
        {activeTab === "training_topics" && (
          <RefCrudSection
            tableName="training_topics_catalog"
            prefix="TRN"
            extraFields={[
              {
                key: "training_type",
                label: "النوع",
                type: "select",
                options: [
                  { value: "field", label: "تدريب ميداني" },
                  { value: "hse", label: "أمن وسلامة" },
                ],
              },
              { key: "category", label: "التصنيف الفرعي", type: "text" },
              { key: "lesson_title", label: "عنوان الدرس (منفصل عن اسم الموضوع)", type: "text" },
              { key: "outline_text", label: "بنود الموضوع (سطر لكل بند)", type: "textarea" },
              { key: "lesson_content", label: "محتوى الدرس الكامل (## عنوان فرعي، - نقطة، سطر فاضي = فقرة جديدة)", type: "textarea" },
              {
                key: "target_audience",
                label: "الفئة المستهدفة",
                type: "select",
                options: [
                  { value: "all", label: "كل الأفراد" },
                  { value: "supervisors", label: "المشرفين" },
                ],
              },
            ]}
          />
        )}
        {activeTab === "site_categories" && (
          <RefCrudSection tableName="ref_site_categories" prefix="SCA" />
        )}
        {activeTab === "point_types" && (
          <RefCrudSection tableName="ref_deployment_point_types" prefix="PTT" />
        )}
      </div>
    </div>
  );
}
