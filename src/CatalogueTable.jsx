import React from 'react';
import {Icon, Table, Text} from '@gravity-ui/uikit';

export function CatalogueTable({
    label,
    rows,
    rowId = (row) => row.id,
    onOpen,
    canOpen,
    icon,
    subjectLabel,
    columns,
    emptyMessage,
    details,
}) {
    function title(row) {
        const data = icon(row);
        return (
            <>
                {data && <Icon data={data} />}
                {row.title}
            </>
        );
    }

    return (
        <Table
            aria-label={label}
            width="max"
            verticalAlign="middle"
            wordWrap
            data={rows}
            getRowDescriptor={(row) => ({id: rowId(row)})}
            onRowClick={
                canOpen
                    ? (row) => {
                          if (canOpen(row)) onOpen(row);
                      }
                    : onOpen
            }
            emptyMessage={emptyMessage}
            columns={[
                {
                    id: 'title',
                    name: 'Название',
                    template: (row) => (
                        <div className="workName">
                            {canOpen && !canOpen(row) ? (
                                <span className="catalogueTitle">
                                    {title(row)}
                                </span>
                            ) : (
                                <button type="button" className="catalogueTitle">
                                    {title(row)}
                                </button>
                            )}
                            {subjectLabel && (
                                <Text variant="caption-2" color="secondary">
                                    {subjectLabel(row)}
                                </Text>
                            )}
                            {details?.(row)}
                        </div>
                    ),
                },
                ...columns,
            ]}
        />
    );
}
