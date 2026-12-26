import {useThemeMenuItems} from './Appearance';
import {assessmentPage} from './assessment';
import React, {useEffect, useState} from 'react';
import {AsideHeader, FooterItem, MobileHeader} from '@gravity-ui/navigation';
import {Avatar, Button, DropdownMenu, Icon, Text, User} from '@gravity-ui/uikit';
import {
    ArrowRightFromSquare,
    Person,
    Sun,
    Code,
    Database,
    BookOpen,
    House,
    PencilToSquare,
    Medal,
} from '@gravity-ui/icons';

const narrowScreen = window.matchMedia('(max-width: 880px)');
const pages = [
    {id: 'Главная', icon: House},
    {id: 'Предметы', icon: BookOpen},
    {id: 'Практические работы', icon: PencilToSquare},
    {id: assessmentPage, icon: Medal},
];

export function WorkspaceNavigation({
    page,
    go,
    teacher,
    user,
    onLogout,
    compact,
    onChangeCompact,
    children,
}) {
    const [mobile, setMobile] = useState(narrowScreen.matches);
    useEffect(() => {
        const update = () => setMobile(narrowScreen.matches);
        narrowScreen.addEventListener('change', update);
        return () => narrowScreen.removeEventListener('change', update);
    }, []);
    const themeItems = useThemeMenuItems();
    const links = teacher ? [...pages, {id: 'Банк задач и тестов', icon: Database}] : pages;
    const items = links.map(({id, icon}) => ({
        id,
        icon,
        title: id,
        current: id === page,
        onItemClick: () => go(id),
    }));
    const name = user.name;
    const avatar = {text: name};
    const description = teacher ? 'Преподаватель' : 'Студент';
    const profileLabel = `Меню профиля: ${name}`;
    const profile = (
        <DropdownMenu
            switcherWrapperClassName="profileSwitcher"
            popupProps={{placement: 'top-start'}}
            renderSwitcher={({onClick, onKeyDown}) =>
                mobile ? (
                    <Button
                        view="flat"
                        size="xl"
                        width="max"
                        onClick={onClick}
                        onKeyDown={onKeyDown}
                        aria-label={profileLabel}
                        aria-haspopup="menu"
                    >
                        <User avatar={avatar} name={name} description={description} />
                    </Button>
                ) : (
                    <FooterItem
                        id="profile"
                        title={profileLabel}
                        regularSize
                        compact={compact}
                        menuItemAriaProps={{tabIndex: 0, 'aria-haspopup': 'menu'}}
                        onItemClick={(_, __, event) => onClick(event)}
                        itemWrapper={(_, renderRow) =>
                            renderRow({
                                icon: <Avatar {...avatar} size="s" />,
                                title: (
                                    <span className="profileDetails">
                                        <Text variant="body-2">{name}</Text>
                                        <Text variant="caption-2" color="secondary">
                                            {description}
                                        </Text>
                                    </span>
                                ),
                            })
                        }
                    />
                )
            }
            items={[
                {
                    text: 'Тема оформления',
                    iconStart: <Icon data={Sun} />,
                    items: themeItems,
                },
                ...(teacher
                    ? [
                          {
                              text: 'Ключи API',
                              iconStart: <Icon data={Person} />,
                              action: () => go('Ключи API'),
                          },
                      ]
                    : []),
                [
                    {
                        text: 'Выйти',
                        iconStart: <Icon data={ArrowRightFromSquare} />,
                        action: onLogout,
                    },
                ],
            ]}
        />
    );
    const logo = {text: 'Контест', textSize: 20, icon: Code, onClick: () => go('Главная')};
    return mobile ? (
        <MobileHeader
            logo={logo}
            burgerOpenTitle="Открыть меню"
            burgerCloseTitle="Закрыть меню"
            burgerMenu={{items, renderFooter: () => profile}}
            renderContent={() => children}
        />
    ) : (
        <AsideHeader
            logo={logo}
            menuItems={items}
            compact={compact}
            onChangeCompact={onChangeCompact}
            expandTitle="Развернуть меню"
            collapseTitle="Свернуть меню"
            renderFooter={() => profile}
            renderContent={() => children}
        />
    );
}
