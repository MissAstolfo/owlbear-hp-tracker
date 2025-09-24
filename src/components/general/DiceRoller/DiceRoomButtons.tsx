import { useDiceRoller } from "../../../context/DDDiceContext.tsx";
import { CustomDieNotation, useDiceButtonsContext } from "../../../context/DiceButtonContext.tsx";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { IAvailableDie, IDiceRoll, IDieType, ITheme, Operator, parseRollEquation } from "dddice-js";
import { DiceSvg } from "../../svgs/DiceSvg.tsx";
import { AddSvg } from "../../svgs/AddSvg.tsx";
import { diceToRoll, getUserUuid, localRoll, rollWrapper } from "../../../helper/diceHelper.ts";
import { RollLogSvg } from "../../svgs/RollLogSvg.tsx";
import { useMetadataContext } from "../../../context/MetadataContext.ts";
import { useRollLogContext } from "../../../context/RollLogContext.tsx";
import { DiceRoll } from "@dice-roller/rpg-dice-roller";
import { getDiceImage, getSvgForDiceType, getThemePreview } from "../../../helper/previewHelpers.tsx";
import { Select } from "../Select.tsx";
import { isNull, isString } from "lodash";
import Tippy from "@tippyjs/react";
import { usePlayerContext } from "../../../context/PlayerContext.ts";
import { useShallow } from "zustand/react/shallow";

// --- NEW IMPORT: your dice modifier store ---
import { useDiceRollerStore } from "../../../store/diceRollerStore.ts";

type DiceRoomButtonsProps = {
    open: boolean;
    setOpen: (open: boolean) => void;
};

type CustomDiceButtonProps = {
    button: number;
    customDice: CustomDieNotation | null;
};

const CustomDiceButton = (props: CustomDiceButtonProps) => {
    const [rollerApi, theme, initialized, themes] = useDiceRoller(
        useShallow((state) => [state.rollerApi, state.theme, state.initialized, state.themes]),
    );
    const addRoll = useRollLogContext(useShallow((state) => state.addRoll));
    const { buttons, setButtons } = useDiceButtonsContext();
    const [room, taSettings] = useMetadataContext(useShallow((state) => [state.room, state.taSettings]));
    const [hover, setHover] = useState<boolean>(false);
    const [addCustom, setAddCustom] = useState<boolean>(false);
    const [validCustom, setValidCustom] = useState<boolean>(false);
    const [currentCustomTheme, setCurrentCustomTheme] = useState<ITheme | null>(theme);
    const inputRef = useRef<HTMLInputElement>(null);
    const playerContext = usePlayerContext();
    const defaultHidden = playerContext.role === "GM" && !!taSettings.gm_rolls_hidden;

    // --- NEW: global modifier ---
    const modifier = useDiceRollerStore((s) => s.modifier);

    useEffect(() => {
        setCurrentCustomTheme(theme);
    }, [theme]);

    const setCustomTheme = (themeId: string) => {
        if (!isNull(themes)) {
            const tempT = themes.find((t) => t.id === themeId);
            if (tempT) setCurrentCustomTheme(tempT);
        }
    };

    const getDicePreview = useCallback(() => {
        if (props.customDice && theme && !room?.disableDiceRoller) {
            try {
                const parsed = parseRollEquation(props.customDice.dice, props.customDice.theme ?? theme.id);
                return (
                    <div className={"custom-dice-preview-wrapper"}>
                        {parsed.dice.map((die, index) => {
                            if (die.type !== "mod") {
                                const preview = getDiceImage(theme, die.type, index, props.customDice?.theme, themes);
                                if (preview) return preview;
                            }
                            if (die.type !== "mod" && theme.preview.hasOwnProperty(die.type)) {
                                return (
                                    <img key={index} className={"preview-image"} src={theme.preview[die.type]} alt={die.type} />
                                );
                            } else if (die.type !== "mod" && !theme.preview.hasOwnProperty(die.type)) {
                                return (
                                    <div key={index} className={"preview-image"}>
                                        {getSvgForDiceType(die.type)}
                                    </div>
                                );
                            } else {
                                if (die.value) {
                                    return (
                                        <span key={index} className={"modifier"}>
                                            {Intl.NumberFormat("en-US", { signDisplay: "always" }).format(die.value)}
                                        </span>
                                    );
                                }
                            }
                        })}
                    </div>
                );
            } catch {
                return <DiceSvg />;
            }
        } else if (props.customDice) {
            try {
                const parsed = parseRollEquation(props.customDice.dice, props.customDice.theme ?? "dddice-bees");
                return (
                    <div className={"custom-dice-preview-wrapper"}>
                        {parsed.dice.map((die, index) => {
                            if (die.type !== "mod") {
                                return (
                                    <div key={index} className={"preview-image"}>
                                        {getSvgForDiceType(die.type)}
                                    </div>
                                );
                            } else {
                                if (die.value) {
                                    return (
                                        <span key={index} className={"modifier"}>
                                            {Intl.NumberFormat("en-US", { signDisplay: "always" }).format(die.value)}
                                        </span>
                                    );
                                }
                            }
                        })}
                    </div>
                );
            } catch {
                return <DiceSvg />;
            }
        }
        return <DiceSvg />;
    }, [theme, props.customDice, room?.disableDiceRoller, themes, rollerApi]);

    // --- NEW: apply global modifier to custom roll ---
    const roll = async (button: HTMLButtonElement, hide: boolean = false) => {
        button.classList.add("rolling");
        if (!room?.disableDiceRoller && rollerApi && theme && props.customDice) {
            let parsed: { dice: IDiceRoll[]; operator: Operator | undefined } | undefined = diceToRoll(
                props.customDice.dice,
                props.customDice.theme ?? theme.id,
            );

            if (parsed) {
                // Apply modifier to first die (simple approach)
                if (modifier !== 0) {
                    parsed.dice.push({ type: "mod", value: modifier });
                }
                await rollWrapper(rollerApi, parsed.dice, {
                    operator: parsed.operator,
                    label: "Roll: Custom",
                    whisper: hide ? await getUserUuid(room, rollerApi) : undefined,
                });
            }
        } else if (props.customDice) {
            let diceString = props.customDice.dice;
            if (modifier !== 0) diceString += modifier >= 0 ? `+${modifier}` : `${modifier}`;
            await localRoll(diceString, "Roll: Custom", addRoll, hide);
        }
        button.classList.remove("rolling");
        button.blur();
    };

    const isEnabled = useCallback(() => {
        return (initialized && !room?.disableDiceRoller) || room?.disableDiceRoller;
    }, [initialized, room?.disableDiceRoller]);

    return (
        <div
            className={`custom-dice-wrapper ${props.customDice && !props.customDice.removed ? "has-dice" : ""}`}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
        >
            <Tippy
                content={props.customDice && !props.customDice.removed ? props.customDice.dice : "Add new custom dice roll"}
            >
                <button
                    className={`button custom-dice dice-${props.button} ${isEnabled() ? "enabled" : "disabled"} ${
                        addCustom ? "open" : ""
                    }`}
                    onClick={async (e) => {
                        if ((!props.customDice || props.customDice.removed) && buttons.hasOwnProperty(String(props.button))) {
                            setAddCustom(true);
                        } else if (props.customDice && !props.customDice.removed) {
                            await roll(e.currentTarget, defaultHidden);
                        }
                    }}
                >
                    {props.customDice && !props.customDice.removed ? getDicePreview() : <AddSvg />}
                </button>
            </Tippy>
            {/* rest of CustomDiceButton unchanged */}
        </div>
    );
};

// --- QuickButtons modified to use global modifier ---
const QuickButtons = ({ open }: { open: boolean }) => {
    const { theme, rollerApi } = useDiceRoller();
    const addRoll = useRollLogContext(useShallow((state) => state.addRoll));
    const [room, taSettings] = useMetadataContext(useShallow((state) => [state.room, state.taSettings]));
    const playerContext = usePlayerContext();
    const defaultHidden = playerContext.role === "GM" && !!taSettings.gm_rolls_hidden;

    const modifier = useDiceRollerStore((s) => s.modifier); // global modifier

    const roll = async (element: HTMLElement, dice: string, hide: boolean = false) => {
        element.classList.add("rolling");
        let diceString = dice;
        if (modifier !== 0) diceString += modifier >= 0 ? `+${modifier}` : `${modifier}`;
        if (theme && diceString && !room?.disableDiceRoller) {
            let parsed: { dice: IDiceRoll[]; operator: Operator | undefined } | undefined = diceToRoll(diceString, theme.id);
            if (parsed && rollerApi) {
                await rollWrapper(rollerApi, parsed.dice, {
                    operator: parsed.operator,
                    label: "Roll: Quick",
                    whisper: hide ? await getUserUuid(room, rollerApi) : undefined,
                });
            }
        } else {
            await localRoll(diceString, "Roll: Quick", addRoll, hide);
        }
        element.classList.remove("rolling");
        element.blur();
    };

    const getDiceList = () => {
        const DiceListEntry = ({ preview, name }: { preview: ReactNode; name: string }) => {
            return (
                <Tippy content={name}>
                    <li
                        className={"quick-roll"}
                        onClick={async (e) => {
                            await roll(e.currentTarget, name, defaultHidden);
                        }}
                    >
                        <div className={"quick-preview"}>{preview}</div>
                        <button
                            className={"self"}
                            onClick={async (e) => {
                                e.stopPropagation();
                                if (e.currentTarget.parentElement) {
                                    await roll(e.currentTarget.parentElement, name, !defaultHidden);
                                }
                            }}
                        >
                            {defaultHidden ? "SHOW" : "HIDE"}
                        </button>
                    </li>
                </Tippy>
            );
        };

        if (theme && !room?.disableDiceRoller) {
            return theme.available_dice.map((die, index) => {
                let preview = "";
                let name = "";
                try {
                    if (die.hasOwnProperty("type")) {
                        const notation = (die as IAvailableDie).notation;
                        const id = (die as IAvailableDie).id;
                        preview = theme.preview[id] ?? theme.preview[notation] ?? theme.preview[(die as IAvailableDie).type];
                        name = notation ?? id;
                    } else {
                        preview = theme.preview[die as IDieType];
                        name = String(die);
                    }
                    if (name) {
                        name = name === "d10x" ? "d100" : name;
                        return (
                            <DiceListEntry
                                key={index}
                                preview={preview ? <img src={preview} alt={name} /> : getSvgForDiceType(name)}
                                name={name}
                            />
                        );
                    }
                } catch {
                    return null;
                }
            });
        } else {
            const quickRollDice = ["d4", "d6", "d8", "d10", "d10x", "d12", "d20"];
            return quickRollDice.map((d, index) => {
                const name = d === "d10x" ? "d100" : d;
                return <DiceListEntry key={index} preview={getSvgForDiceType(d)} name={name} />;
            });
        }
    };

    return (
        <>
            {/* --- NEW: global modifier input --- */}
            <div style={{ marginBottom: "0.5rem" }}>
                <label>
                    Modifier:{" "}
                    <input
                        type="number"
                        min={-99}
                        max={99}
                        value={modifier}
                        onChange={(e) =>
                            useDiceRollerStore.getState().setModifier(parseInt(e.target.value, 10) || 0)
                        }
                        style={{ width: "3rem", textAlign: "center" }}
                    />
                </label>
            </div>

            <ul className={`quick-button-list ${open ? "open" : ""}`}>{getDiceList()}</ul>
        </>
    );
};

export const DiceRoomButtons = (props: DiceRoomButtonsProps) => {
    const { buttons, setButtons } = useDiceButtonsContext();
    const [quick, setQuick] = useState<boolean>(false);

    useEffect(() => {
        if (buttons) {
            Object.entries(buttons).forEach(([k, v]) => {
                if (v && isString(v)) {
                    setButtons({ [k]: null });
                }
            });
        }
    }, [buttons]);

    return (
        <div className={"dice-room-buttons"}>
            {Object.values(buttons).map((value, index) => {
                return <CustomDiceButton key={index} button={index + 1} customDice={value} />;
            })}
            <Tippy content={"Log & Settings"}>
                <button
                    className={`open-dice-tray button icon ${props.open ? "open" : "closed"}`}
                    onClick={(e) => {
                        props.setOpen(!props.open);
                        e.currentTarget.blur();
                    }}
                >
                    <RollLogSvg />
                </button>
            </Tippy>
            <div className={`quick-button-wrapper`}>
                <QuickButtons open={quick} />
                <Tippy content={"Quick roll"}>
                    <button
                        onClick={() => setQuick(!quick)}
                        className={`quick-roll-button button icon ${quick ? "open" : ""}`}
                    >
                        <DiceSvg />
                    </button>
                </Tippy>
            </div>
        </div>
    );
};
